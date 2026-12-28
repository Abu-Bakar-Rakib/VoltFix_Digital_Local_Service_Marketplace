from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from .models import Booking, BookingStatus, BookingType, BookingPhoto, BookingStatusHistory, Quote, QuoteStatus
from .serializers import BookingSerializer, QuoteSerializer
from .scheduling import (
    BD_TZ,
    _format_bd_time,
    dispatch_scheduled_job_reminders,
    find_provider_schedule_conflict,
    format_conflict_details,
    format_conflict_message,
)
from electricians.models import ElectricianProfile, Service
from accounts.models import Notification


PENDING_DIRECT_BOOKING_TIMEOUT_HOURS = 1
AUTO_DISCARD_REASON = 'Automatically discarded: provider did not accept or reject within 1 hour.'


def expire_stale_pending_bookings(booking_ids=None):
    """Auto-discard DIRECT bookings left PENDING beyond 1 hour without provider accept/reject."""
    cutoff = timezone.now() - timedelta(hours=PENDING_DIRECT_BOOKING_TIMEOUT_HOURS)
    with transaction.atomic():
        qs = Booking.objects.select_for_update().filter(
            type=BookingType.DIRECT,
            status=BookingStatus.PENDING,
            createdAt__lte=cutoff,
        ).select_related('customer', 'electrician__user')
        if booking_ids is not None:
            qs = qs.filter(id__in=booking_ids)

        expired = list(qs)
        if not expired:
            return 0

        from accounts.models import Notification

        for b in expired:
            b.status = BookingStatus.CANCELLED
            b.cancellationReason = AUTO_DISCARD_REASON
            b.cancelledBy = None
            b.save(update_fields=['status', 'cancellationReason', 'cancelledBy', 'updatedAt'])

            BookingStatusHistory.objects.create(
                booking=b,
                fromStatus=BookingStatus.PENDING,
                toStatus=BookingStatus.CANCELLED,
                changedBy=b.customer,
                reason=AUTO_DISCARD_REASON,
                metadata={'autoDiscarded': True, 'timeoutHours': PENDING_DIRECT_BOOKING_TIMEOUT_HOURS},
            )

            Notification.objects.create(
                user=b.customer,
                title=f'Booking #{b.bookingNumber} Auto-Discarded',
                message='The specialist did not respond within 1 hour, so your booking request was automatically discarded.',
                type='BOOKING_STATUS',
                entityId=str(b.id),
                entityType='BOOKING',
            )
            if b.electrician and b.electrician.user_id and b.electrician.user_id != b.customer_id:
                Notification.objects.create(
                    user=b.electrician.user,
                    title=f'Booking #{b.bookingNumber} Expired',
                    message='Booking request expired after 1 hour without acceptance or rejection and was discarded.',
                    type='BOOKING_STATUS',
                    entityId=str(b.id),
                    entityType='BOOKING',
                )
        return len(expired)


def _parse_scheduled_at(raw_value):
    """Parse an ISO datetime string into a timezone-aware datetime, or None if invalid."""
    if not raw_value:
        return None
    dt = parse_datetime(str(raw_value))
    if dt is None:
        return None
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.get_current_timezone())
    return dt

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def create_direct_booking(request):
    data = request.data
    electrician_id = data.get('serviceProviderId') or data.get('electricianId')
    service_id = data.get('serviceId')
    scheduled_at = _parse_scheduled_at(data.get('scheduledAt'))
    if not scheduled_at:
        return api_error('Valid scheduledAt datetime is required', code='INVALID_INPUT', status_code=400)
    problem_desc = data.get('problemDescription', '')
    try:
        duration_min = max(30, int(data.get('estimatedDurationMin') or 60))
    except (TypeError, ValueError):
        duration_min = 60

    electrician = ElectricianProfile.objects.select_for_update().filter(id=electrician_id).first()
    if not electrician:
        return api_error('Service provider not found', code='NOT_FOUND', status_code=404)
    from invoices.views import enforce_expired_due_grace_periods
    enforce_expired_due_grace_periods([electrician])
    electrician.refresh_from_db()
    if electrician.isSuspended:
        return api_error('This specialist is temporarily unavailable for new bookings.', code='PROVIDER_SUSPENDED', status_code=400)

    conflict = find_provider_schedule_conflict(electrician, scheduled_at, duration_min)
    if conflict:
        return api_error(
            format_conflict_message(conflict, for_provider=False),
            code='SCHEDULE_CONFLICT',
            status_code=409,
            details=format_conflict_details(conflict),
        )

    service = Service.objects.filter(id=service_id).first() if service_id else None

    booking = Booking.objects.create(
        customer=request.user,
        electrician=electrician,
        service=service,
        category=service.category if service else None,
        type=BookingType.DIRECT,
        status=BookingStatus.PENDING,
        isEmergency=data.get('isEmergency', False),
        problemDescription=problem_desc,
        scheduledAt=scheduled_at,
        estimatedDurationMin=duration_min,
        estimatedPrice=float(service.basePrice) if service else float(electrician.hourlyRate or 0),
        addressStreet=data.get('addressStreet', 'Dhaka'),
        addressCity=data.get('addressCity', 'Dhaka'),
        addressZip=data.get('addressZip', ''),
        addressLat=float(data.get('addressLat', 23.8103)),
        addressLng=float(data.get('addressLng', 90.4125)),
        customerPhone=data.get('customerPhone') or request.user.phone or '+8801700000000',
        electricianPhone=electrician.user.phone
    )

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=None,
        toStatus=BookingStatus.PENDING,
        changedBy=request.user,
        reason='Booking requested by customer'
    )

    if electrician.user_id and electrician.user_id != request.user.id:
        service_label = service.title if service else 'Direct Service'
        urgency = 'URGENT 24/7 ' if booking.isEmergency else ''
        Notification.objects.create(
            user=electrician.user,
            title=f'New {urgency}Booking Request #{booking.bookingNumber}',
            message=f'{request.user.name} requested {service_label} in {booking.addressCity or "Dhaka"}. Respond within 1 hour to accept or decline.',
            type='NEW_BOOKING',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking request created.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_open_request(request):
    data = request.data
    scheduled_at = _parse_scheduled_at(data.get('scheduledAt'))
    if not scheduled_at:
        return api_error('Valid scheduledAt datetime is required', code='INVALID_INPUT', status_code=400)
    cat_obj = None
    cat_ref = str(data.get('categoryId') or '').strip()
    if cat_ref:
        import uuid as _uuid
        from electricians.models import Category
        try:
            _uuid.UUID(cat_ref)
            cat_obj = Category.objects.filter(id=cat_ref).first()
        except ValueError:
            cat_obj = Category.objects.filter(slug=cat_ref).first()

    raw_budget = data.get('estimatedPrice')
    budget_val = None
    if raw_budget is not None and str(raw_budget).strip() != '':
        try:
            budget_val = float(raw_budget)
        except (TypeError, ValueError):
            budget_val = None

    booking = Booking.objects.create(
        customer=request.user,
        category=cat_obj,
        type=BookingType.OPEN_REQUEST,
        status=BookingStatus.PENDING,
        isEmergency=data.get('isEmergency', False),
        problemDescription=data.get('problemDescription', ''),
        scheduledAt=scheduled_at,
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60)),
        estimatedPrice=budget_val,
        addressStreet=data.get('addressStreet', 'Dhaka'),
        addressCity=data.get('addressCity', 'Dhaka'),
        addressZip=data.get('addressZip', ''),
        addressLat=float(data.get('addressLat', 23.8103)),
        addressLng=float(data.get('addressLng', 90.4125)),
        customerPhone=data.get('customerPhone') or request.user.phone or '+8801700000000'
    )

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=None,
        toStatus=BookingStatus.PENDING,
        changedBy=request.user,
        reason='Open service request posted'
    )

    matching_providers = ElectricianProfile.objects.filter(
        verificationStatus='APPROVED',
        isSuspended=False,
    ).select_related('user')
    from invoices.views import enforce_expired_due_grace_periods
    enforce_expired_due_grace_periods(matching_providers)
    matching_providers = matching_providers.filter(isSuspended=False)
    if booking.addressCity:
        city_matches = matching_providers.filter(city__iexact=booking.addressCity)
        if city_matches.exists():
            matching_providers = city_matches
    cat_prefix = f"[{booking.category.name}] " if booking.category else ""
    budget_suffix = f" • Budget: ৳{booking.estimatedPrice:.0f}" if booking.estimatedPrice else ""
    for provider in matching_providers[:25]:
        if provider.user_id and provider.user_id != request.user.id:
            Notification.objects.create(
                user=provider.user,
                title=f'New Open Request #{booking.bookingNumber}',
                message=f'{cat_prefix}{request.user.name} posted an open job in {booking.addressCity or "Dhaka"}{budget_suffix}: {(booking.problemDescription or "Service request")[:100]}',
                type='OPEN_REQUEST',
                entityId=str(booking.id),
                entityType='BOOKING',
            )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Open request created.', status_code=201)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_bookings_list(request):
    expire_stale_pending_bookings()
    dispatch_scheduled_job_reminders(user=request.user)
    user = request.user
    if user.role in ('SERVICE_PROVIDER', 'ELECTRICIAN'):
        profile = getattr(user, 'electricianProfile', None)
        qs = Booking.objects.filter(electrician=profile) if profile else Booking.objects.none()
    elif user.role == 'ADMIN':
        qs = Booking.objects.all()
    else:
        qs = Booking.objects.filter(customer=user)

    return api_success(data=BookingSerializer(qs.select_related('customer', 'electrician__user', 'service').prefetch_related('statusHistory', 'quotes__electrician__user'), many=True, context={'request': request}).data)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def open_requests_list(request):
    now_local = timezone.localtime(timezone.now())
    start_of_today = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    qs = Booking.objects.filter(
        type=BookingType.OPEN_REQUEST,
        status=BookingStatus.PENDING,
        scheduledAt__gte=start_of_today,
    ).select_related('customer').prefetch_related('quotes__electrician__user')
    return api_success(data=BookingSerializer(qs, many=True, context={'request': request}).data)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def booking_detail_view(request, id):
    expire_stale_pending_bookings([id])
    booking = Booking.objects.filter(id=id).select_related('customer', 'electrician__user', 'service').prefetch_related('photos', 'quotes__electrician__user', 'statusHistory').first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = bool(profile and booking.electrician_id == profile.id)
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_electrician or is_admin):
        return api_error('You do not have permission to view this booking.', code='FORBIDDEN', status_code=403)

    dispatch_scheduled_job_reminders(user=request.user, bookings=[booking])
    return api_success(data=BookingSerializer(booking, context={'request': request}).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def update_booking_status(request, id):
    expire_stale_pending_bookings([id])
    booking = Booking.objects.select_for_update().filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_electrician = profile and booking.electrician_id == profile.id
    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_electrician or is_customer or is_admin):
        return api_error('You do not have permission to update this booking', code='FORBIDDEN', status_code=403)

    if booking.status == BookingStatus.CANCELLED:
        is_expired = booking.cancellationReason == AUTO_DISCARD_REASON
        return api_error(
            'This booking request expired after 1 hour without a response and was automatically discarded.'
            if is_expired
            else 'This booking has already been cancelled.',
            code='BOOKING_EXPIRED' if is_expired else 'BOOKING_CANCELLED',
            status_code=400,
        )

    to_status = request.data.get('status')
    reason = request.data.get('reason', '')
    if to_status not in BookingStatus.values:
        return api_error('Invalid status transition', code='VALIDATION_ERROR', status_code=400)

    # Customers cannot advance or complete provider work milestones
    if not (is_electrician or is_admin):
        return api_error(
            'Only the assigned service provider can update or complete this job.',
            code='FORBIDDEN',
            status_code=403,
        )

    if is_electrician and profile:
        from invoices.views import enforce_expired_due_grace_periods
        enforce_expired_due_grace_periods([profile])
        profile.refresh_from_db()

    if (
        booking.status == BookingStatus.PENDING
        and to_status == BookingStatus.ACCEPTED
        and is_electrician
        and not is_admin
        and profile
        and profile.isSuspended
    ):
        return api_error(
            'Your account is suspended due to commission due limit. Please pay your due balance to accept new jobs.',
            code='PROVIDER_SUSPENDED',
            status_code=403,
        )

    if booking.status == BookingStatus.PENDING and to_status == BookingStatus.ACCEPTED and booking.electrician:
        locked_provider = ElectricianProfile.objects.select_for_update().filter(id=booking.electrician_id).first()
        conflict = find_provider_schedule_conflict(
            locked_provider,
            booking.scheduledAt,
            booking.estimatedDurationMin,
            exclude_booking_id=booking.id,
        )
        if conflict:
            return api_error(
                format_conflict_message(conflict, for_provider=bool(is_electrician)),
                code='SCHEDULE_CONFLICT',
                status_code=409,
                details=format_conflict_details(conflict),
            )

    from_status = booking.status
    if from_status == BookingStatus.ON_THE_WAY and to_status == BookingStatus.IN_PROGRESS and booking.startOtp and not is_admin:
        submitted_otp = str(request.data.get('otp') or '').strip()
        if submitted_otp != str(booking.startOtp).strip():
            return api_error(
                'Enter the valid 4-digit Start OTP from the customer before starting work.',
                code='INVALID_OTP',
                status_code=400,
            )

    booking.status = to_status
    if to_status == BookingStatus.ACCEPTED and not booking.startOtp:
        import random
        booking.startOtp = f'{random.randint(1000, 9999)}'
    booking.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=from_status,
        toStatus=to_status,
        changedBy=request.user,
        reason=reason
    )

    from accounts.models import Notification
    if to_status != BookingStatus.ACCEPTED:
        Notification.objects.filter(
            type__in=['SCHEDULE_REMINDER_PRE', 'SCHEDULE_REMINDER_DUE'],
            entityType='BOOKING',
            entityId=str(booking.id),
        ).delete()
    recipient = booking.electrician.user if is_customer and booking.electrician else booking.customer
    if recipient and recipient.id != request.user.id:
        if from_status == BookingStatus.PENDING and to_status == BookingStatus.ACCEPTED and booking.scheduledAt:
            s_bd = booking.scheduledAt.astimezone(BD_TZ)
            sched_txt = f"{s_bd.strftime('%d %b %Y')}, {_format_bd_time(booking.scheduledAt)}"
            notif_msg = f'Booking confirmed for {sched_txt}. Specialist schedule has been updated and locked for your service.'
        else:
            notif_msg = f'Booking status changed from {from_status} to {to_status}.'
        Notification.objects.create(
            user=recipient,
            title=f'Booking #{booking.bookingNumber} {to_status.replace("_", " ").title()}',
            message=notif_msg,
            type='BOOKING_STATUS',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message=f"Booking status updated to {to_status}.")

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def cancel_booking(request, id):
    expire_stale_pending_bookings([id])
    booking = Booking.objects.select_for_update().filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_electrician = profile and booking.electrician_id == profile.id
    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_electrician or is_customer or is_admin):
        return api_error('You do not have permission to cancel this booking', code='FORBIDDEN', status_code=403)

    if booking.status == BookingStatus.CANCELLED:
        return api_error(
            'This booking has already been cancelled or discarded.',
            code='ALREADY_CANCELLED',
            status_code=400,
        )

    if booking.status in (BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED):
        return api_error(
            'Cannot cancel booking once the specialist is on the way or work has started.',
            code='BOOKING_LOCKED',
            status_code=400,
        )

    reason = request.data.get('reason', 'Cancelled by user')
    from_status = booking.status
    booking.status = BookingStatus.CANCELLED
    booking.cancellationReason = reason
    booking.cancelledBy = request.user
    booking.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=from_status,
        toStatus=BookingStatus.CANCELLED,
        changedBy=request.user,
        reason=reason
    )
    from invoices.views import reverse_booking_commission
    reverse_booking_commission(booking)

    from accounts.models import Notification
    Notification.objects.filter(
        type__in=['SCHEDULE_REMINDER_PRE', 'SCHEDULE_REMINDER_DUE'],
        entityType='BOOKING',
        entityId=str(booking.id),
    ).delete()
    recipient = booking.customer if is_electrician else (booking.electrician.user if is_customer and booking.electrician else None)
    if recipient and recipient.id != request.user.id:
        is_rejection = is_electrician and from_status == BookingStatus.PENDING
        Notification.objects.create(
            user=recipient,
            title=(
                f'Booking #{booking.bookingNumber} Rejected'
                if is_rejection
                else f'Booking #{booking.bookingNumber} Cancelled'
            ),
            message=(
                f'{request.user.name} rejected your booking request. Reason: {reason}'
                if is_rejection
                else f'Booking #{booking.bookingNumber} was cancelled. Reason: {reason}'
            ),
            type='BOOKING_STATUS',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking cancelled.')

# Quote Views
@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def submit_quote(request, bookingId):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only service providers can submit quotes', code='FORBIDDEN', status_code=403)
    from invoices.views import enforce_expired_due_grace_periods
    enforce_expired_due_grace_periods([profile])
    profile.refresh_from_db()
    if profile.isSuspended:
        return api_error(
            'Your account is suspended due to commission due limit. Pay your due balance to submit quotes.',
            code='PROVIDER_SUSPENDED',
            status_code=403,
        )

    booking = Booking.objects.select_for_update().filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    if booking.type != BookingType.OPEN_REQUEST or booking.status != BookingStatus.PENDING:
        return api_error('This request is no longer accepting quotes.', code='BOOKING_CLOSED', status_code=400)

    try:
        duration_min = max(30, int(request.data.get('estimatedDurationMin') or booking.estimatedDurationMin or 60))
    except (TypeError, ValueError):
        duration_min = max(30, int(booking.estimatedDurationMin or 60))
    locked_provider = ElectricianProfile.objects.select_for_update().filter(id=profile.id).first()
    conflict = find_provider_schedule_conflict(
        locked_provider,
        booking.scheduledAt,
        duration_min,
        exclude_booking_id=booking.id,
    )
    if conflict:
        return api_error(
            format_conflict_message(conflict, for_provider=True),
            code='SCHEDULE_CONFLICT',
            status_code=409,
            details=format_conflict_details(conflict),
        )

    if Quote.objects.filter(booking=booking, electrician=profile).exists():
        return api_error('Quote already sent for this request.', code='QUOTE_ALREADY_SENT', status_code=409)

    data = request.data
    try:
        estimated_price = float(data.get('estimatedPrice', 0.0))
    except (TypeError, ValueError):
        return api_error('Invalid quote price.', code='INVALID_AMOUNT', status_code=400)
    if estimated_price <= 0 or estimated_price > 50000:
        return api_error('Enter a quote amount above ৳0 (up to ৳50,000).', code='INVALID_AMOUNT', status_code=400)

    quote = Quote.objects.create(
        booking=booking,
        electrician=profile,
        estimatedPrice=estimated_price,
        laborCost=float(data.get('laborCost', 0.0)) if data.get('laborCost') else None,
        partsCost=float(data.get('partsCost', 0.0)) if data.get('partsCost') else None,
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60)),
        note=data.get('note', ''),
        status=QuoteStatus.PENDING
    )

    if booking.customer_id and booking.customer_id != request.user.id:
        Notification.objects.create(
            user=booking.customer,
            title=f'New Quote for #{booking.bookingNumber}',
            message=f'{request.user.name} submitted a quote of ৳{estimated_price:.0f} for your service request.',
            type='QUOTE',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=QuoteSerializer(quote, context={'request': request}).data, message='Quote submitted.', status_code=201)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def quote_detail_view(request, bookingId, quoteId):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only specialists can modify quotes.', code='FORBIDDEN', status_code=403)

    quote = Quote.objects.select_for_update().filter(
        id=quoteId, booking_id=bookingId, electrician=profile
    ).first()
    if not quote:
        return api_error('Quote not found.', code='NOT_FOUND', status_code=404)

    if quote.status != QuoteStatus.PENDING:
        return api_error('Only pending quotes can be edited or withdrawn.', code='QUOTE_LOCKED', status_code=400)

    if request.method == 'DELETE':
        quote.delete()
        return api_success(message='Quote withdrawn.')

    from invoices.views import enforce_expired_due_grace_periods
    enforce_expired_due_grace_periods([profile])
    profile.refresh_from_db()
    if profile.isSuspended:
        return api_error(
            'Your account is suspended due to commission due limit. Pay your due balance to update quotes.',
            code='PROVIDER_SUSPENDED',
            status_code=403,
        )

    old_price = float(quote.estimatedPrice)
    data = request.data
    if 'estimatedPrice' in data:
        try:
            new_price = float(data.get('estimatedPrice'))
        except (TypeError, ValueError):
            return api_error('Invalid quote price.', code='INVALID_AMOUNT', status_code=400)
        if new_price <= 0 or new_price > 50000:
            return api_error('Enter a quote amount above ৳0 (up to ৳50,000).', code='INVALID_AMOUNT', status_code=400)
        quote.estimatedPrice = new_price
    if 'note' in data:
        quote.note = str(data.get('note') or '')
    if 'estimatedDurationMin' in data:
        try:
            quote.estimatedDurationMin = int(data.get('estimatedDurationMin'))
        except (TypeError, ValueError):
            pass
    quote.save()
    quote.booking.save(update_fields=['updatedAt'])

    if quote.booking.customer_id and quote.booking.customer_id != request.user.id and float(quote.estimatedPrice) != old_price:
        Notification.objects.create(
            user=quote.booking.customer,
            title=f'Quote Updated for #{quote.booking.bookingNumber}',
            message=f'{request.user.name} updated their quote from ৳{old_price:.0f} to ৳{quote.estimatedPrice:.0f}.',
            type='QUOTE',
            entityId=str(quote.booking_id),
            entityType='BOOKING',
        )

    return api_success(data=QuoteSerializer(quote, context={'request': request}).data, message='Quote updated.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def accept_quote(request, bookingId, quoteId):
    booking = Booking.objects.select_for_update().filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    if booking.customer_id != request.user.id and getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Booking not owned by you', code='FORBIDDEN', status_code=403)

    quote = Quote.objects.select_for_update().filter(id=quoteId, booking=booking).first()
    if not quote:
        return api_error('Quote not found for this booking', code='NOT_FOUND', status_code=404)

    target_provider = ElectricianProfile.objects.select_for_update().filter(id=quote.electrician_id).first()
    duration_min = max(30, int(quote.estimatedDurationMin or booking.estimatedDurationMin or 60))
    conflict = find_provider_schedule_conflict(
        target_provider,
        booking.scheduledAt,
        duration_min,
        exclude_booking_id=booking.id,
    )
    if conflict:
        return api_error(
            format_conflict_message(conflict, for_provider=False),
            code='SCHEDULE_CONFLICT',
            status_code=409,
            details=format_conflict_details(conflict),
        )

    original_status = booking.status
    quote.status = QuoteStatus.ACCEPTED
    quote.save()

    # Reject other quotes
    other_quotes = list(
        Quote.objects.filter(booking=booking).exclude(id=quote.id).select_related('electrician__user')
    )
    Quote.objects.filter(booking=booking).exclude(id=quote.id).update(status=QuoteStatus.REJECTED)

    # Assign electrician to booking, lock agreed price & advance status
    booking.electrician = quote.electrician
    booking.estimatedPrice = quote.estimatedPrice
    booking.estimatedDurationMin = duration_min
    booking.status = BookingStatus.ACCEPTED
    if not booking.startOtp:
        import random
        booking.startOtp = f'{random.randint(1000, 9999)}'
    if quote.electrician and hasattr(quote.electrician, 'user') and quote.electrician.user:
        booking.electricianPhone = quote.electrician.user.phone or ''
    booking.save()

    if original_status != BookingStatus.ACCEPTED:
        changed_name = (
            quote.electrician.user.name
            if (quote.electrician and hasattr(quote.electrician, 'user') and quote.electrician.user)
            else 'specialist'
        )
        BookingStatusHistory.objects.create(
            booking=booking,
            fromStatus=original_status,
            toStatus=BookingStatus.ACCEPTED,
            changedBy=request.user,
            reason=f"Accepted quote from {changed_name}"
        )

    if quote.electrician and quote.electrician.user_id and quote.electrician.user_id != request.user.id:
        Notification.objects.create(
            user=quote.electrician.user,
            title=f'Quote Accepted for #{booking.bookingNumber}',
            message=f'{request.user.name} accepted your ৳{quote.estimatedPrice:.0f} quote for booking #{booking.bookingNumber}.',
            type='BOOKING_STATUS',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    for rejected in other_quotes:
        if rejected.electrician and rejected.electrician.user_id and rejected.electrician.user_id != request.user.id:
            Notification.objects.create(
                user=rejected.electrician.user,
                title=f'Quote Update for #{booking.bookingNumber}',
                message=f'The customer selected another specialist for request #{booking.bookingNumber}.',
                type='QUOTE',
                entityId=str(booking.id),
                entityType='BOOKING',
            )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Quote accepted.')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def upload_booking_photos(request, id):
    booking = Booking.objects.filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_admin):
        return api_error('Only the customer can upload problem photos for this booking.', code='FORBIDDEN', status_code=403)

    files = request.FILES.getlist('photos') or request.FILES.getlist('photo')
    if not files:
        return api_error('At least one photo file is required.', code='VALIDATION_ERROR', status_code=400)

    from voltfix.uploads import UploadValidationError, validate_and_save_upload
    created = []
    for f in files[:3]:
        try:
            _, _, public_url = validate_and_save_upload(f, subdir='bookings', allow_pdf=False)
            photo = BookingPhoto.objects.create(booking=booking, photoUrl=public_url)
            created.append({'id': str(photo.id), 'photoUrl': photo.photoUrl})
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)

    return api_success(data=created, message='Booking photos uploaded.', status_code=201)
