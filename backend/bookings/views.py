from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from .models import Booking, BookingStatus, BookingType, BookingPhoto, BookingStatusHistory, Quote, QuoteStatus
from .serializers import BookingSerializer, QuoteSerializer
from electricians.models import ElectricianProfile, Service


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
def create_direct_booking(request):
    data = request.data
    electrician_id = data.get('electricianId')
    service_id = data.get('serviceId')
    scheduled_at = _parse_scheduled_at(data.get('scheduledAt'))
    if not scheduled_at:
        return api_error('Valid scheduledAt datetime is required', code='INVALID_INPUT', status_code=400)
    problem_desc = data.get('problemDescription', '')

    electrician = ElectricianProfile.objects.filter(id=electrician_id).first()
    if not electrician:
        return api_error('Electrician not found', code='NOT_FOUND', status_code=404)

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
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60)),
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

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking request created.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_open_request(request):
    data = request.data
    scheduled_at = _parse_scheduled_at(data.get('scheduledAt'))
    if not scheduled_at:
        return api_error('Valid scheduledAt datetime is required', code='INVALID_INPUT', status_code=400)
    booking = Booking.objects.create(
        customer=request.user,
        type=BookingType.OPEN_REQUEST,
        status=BookingStatus.PENDING,
        isEmergency=data.get('isEmergency', False),
        problemDescription=data.get('problemDescription', ''),
        scheduledAt=scheduled_at,
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60)),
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

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Open request created.', status_code=201)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_bookings_list(request):
    user = request.user
    if user.role == 'ELECTRICIAN':
        profile = getattr(user, 'electricianProfile', None)
        qs = Booking.objects.filter(electrician=profile) if profile else Booking.objects.none()
    elif user.role == 'ADMIN':
        qs = Booking.objects.all()
    else:
        qs = Booking.objects.filter(customer=user)

    return api_success(data=BookingSerializer(qs.select_related('customer', 'electrician__user', 'service'), many=True, context={'request': request}).data)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def open_requests_list(request):
    now_local = timezone.localtime(timezone.now())
    start_of_today = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    qs = Booking.objects.filter(
        type=BookingType.OPEN_REQUEST,
        status=BookingStatus.PENDING,
        scheduledAt__gte=start_of_today,
    )
    return api_success(data=BookingSerializer(qs.select_related('customer'), many=True, context={'request': request}).data)

@api_view(['GET'])
@permission_classes([AllowAny])
def booking_detail_view(request, id):
    booking = Booking.objects.filter(id=id).select_related('customer', 'electrician__user', 'service').prefetch_related('photos', 'quotes__electrician__user', 'statusHistory').first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    return api_success(data=BookingSerializer(booking, context={'request': request}).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def update_booking_status(request, id):
    booking = Booking.objects.select_for_update().filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_electrician = profile and booking.electrician_id == profile.id
    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_electrician or is_customer or is_admin):
        return api_error('You do not have permission to update this booking', code='FORBIDDEN', status_code=403)

    to_status = request.data.get('status')
    reason = request.data.get('reason', '')
    if to_status not in BookingStatus.values:
        return api_error('Invalid status transition', code='VALIDATION_ERROR', status_code=400)

    from_status = booking.status
    booking.status = to_status
    booking.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=from_status,
        toStatus=to_status,
        changedBy=request.user,
        reason=reason
    )

    from accounts.models import Notification
    recipient = booking.electrician.user if is_customer and booking.electrician else booking.customer
    if recipient and recipient.id != request.user.id:
        Notification.objects.create(
            user=recipient,
            title=f'Booking #{booking.bookingNumber} {to_status.replace("_", " ").title()}',
            message=f'Booking status changed from {from_status} to {to_status}.',
            type='BOOKING_STATUS',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message=f"Booking status updated to {to_status}.")

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def cancel_booking(request, id):
    booking = Booking.objects.select_for_update().filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_electrician = profile and booking.electrician_id == profile.id
    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_electrician or is_customer or is_admin):
        return api_error('You do not have permission to cancel this booking', code='FORBIDDEN', status_code=403)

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

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking cancelled.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def reschedule_booking(request, id):
    booking = Booking.objects.select_for_update().filter(id=id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_electrician = profile and booking.electrician_id == profile.id
    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_electrician or is_admin):
        return api_error('You do not have permission to reschedule this booking', code='FORBIDDEN', status_code=403)

    new_time = _parse_scheduled_at(request.data.get('scheduledAt'))
    if not new_time:
        return api_error('Valid scheduledAt datetime is required', code='INVALID_INPUT', status_code=400)
    booking.scheduledAt = new_time
    booking.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=booking.status,
        toStatus=booking.status,
        changedBy=request.user,
        reason=f"Rescheduled to {timezone.localtime(new_time).strftime('%d %b %Y, %I:%M %p')}"
    )

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking rescheduled.')

# Quote Views
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def submit_quote(request, bookingId):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only electricians can submit quotes', code='FORBIDDEN', status_code=403)

    booking = Booking.objects.filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    data = request.data
    quote = Quote.objects.create(
        booking=booking,
        electrician=profile,
        estimatedPrice=float(data.get('estimatedPrice', 0.0)),
        laborCost=float(data.get('laborCost', 0.0)) if data.get('laborCost') else None,
        partsCost=float(data.get('partsCost', 0.0)) if data.get('partsCost') else None,
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60)),
        note=data.get('note', ''),
        status=QuoteStatus.PENDING
    )
    return api_success(data=QuoteSerializer(quote).data, message='Quote submitted.', status_code=201)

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

    original_status = booking.status
    quote.status = QuoteStatus.ACCEPTED
    quote.save()

    # Reject other quotes
    Quote.objects.filter(booking=booking).exclude(id=quote.id).update(status=QuoteStatus.REJECTED)

    # Assign electrician to booking & advance status
    booking.electrician = quote.electrician
    booking.status = BookingStatus.ACCEPTED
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

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Quote accepted.')
