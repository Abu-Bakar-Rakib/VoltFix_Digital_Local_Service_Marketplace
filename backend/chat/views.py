from django.utils import timezone
from django.db.models import Q, Count
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from accounts.throttles import AiAnonMinuteThrottle, AiAnonDailyThrottle, AiUserThrottle
from voltfix.response import api_success, api_error
from voltfix.uploads import UploadValidationError, validate_and_save_upload
from .models import Message
from .serializers import MessageSerializer
from bookings.models import Booking, BookingStatus

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def unread_count_view(request):
    """
    Returns total unread count and per-booking unread count for the authenticated user.
    """
    user = request.user
    profile = getattr(user, 'electricianProfile', None)

    booking_q = Q(booking__customer=user)
    if profile:
        booking_q |= Q(booking__electrician=profile)

    unread_messages = Message.objects.filter(
        booking_q,
        isRead=False
    ).exclude(sender=user)

    total_unread = unread_messages.count()

    by_booking_raw = (
        unread_messages.values('booking_id')
        .annotate(unread_count=Count('id'))
    )
    by_booking = {str(item['booking_id']): item['unread_count'] for item in by_booking_raw}

    return api_success(data={
        'totalUnread': total_unread,
        'byBooking': by_booking
    })

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def messages_view(request, bookingId):
    booking = Booking.objects.filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    # Permission check: Customer, assigned electrician, quoting electrician, or Admin
    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = profile and booking.electrician_id == profile.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    has_quoted = profile and booking.quotes.filter(electrician=profile).exists()

    if not (is_customer or is_electrician or is_admin or has_quoted):
        return api_error('You do not have permission to view or send messages for this booking', code='FORBIDDEN', status_code=403)

    if request.method == 'GET':
        messages = Message.objects.filter(booking=booking).select_related('sender').order_by('createdAt')
        return api_success(data=MessageSerializer(messages, many=True).data)

    if booking.status == BookingStatus.PENDING:
        return api_error(
            'Chat is locked until the service provider accepts the booking.',
            code='BOOKING_NOT_ACCEPTED',
            status_code=400,
        )

    # POST: Send new message
    content = request.data.get('content', '').strip()
    if not content and not request.FILES.get('attachment'):
        return api_error('Message content or attachment required', code='VALIDATION_ERROR', status_code=400)

    # Handle optional file attachment
    attachment_url = None
    attachment_type = None
    if 'attachment' in request.FILES:
        file = request.FILES['attachment']
        try:
            _, attachment_type, attachment_url = validate_and_save_upload(
                file, subdir='chat', allow_pdf=False
            )
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)

    msg = Message.objects.create(
        booking=booking,
        sender=request.user,
        content=content or 'Attached file',
        attachmentUrl=attachment_url,
        attachmentType=attachment_type
    )

    return api_success(data=MessageSerializer(msg).data, message='Message sent.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_as_read(request, bookingId):
    booking = Booking.objects.filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = bool(profile and booking.electrician_id == profile.id)
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_electrician or is_admin):
        return api_error(
            'You do not have permission to mark messages as read for this booking.',
            code='FORBIDDEN',
            status_code=403,
        )

    Message.objects.filter(booking_id=bookingId).exclude(sender=request.user).update(isRead=True, readAt=timezone.now())
    return api_success(message='Messages marked as read.')


from .assistant import MAX_MESSAGE_LENGTH, generate_assistant_response


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([AiAnonMinuteThrottle, AiAnonDailyThrottle, AiUserThrottle])
def ai_assistant_view(request):
    message = (request.data.get('message') or '').strip()
    if not message:
        return api_error('Message is required.', status_code=400)
    if len(message) > MAX_MESSAGE_LENGTH:
        return api_error(f'Message is too long (max {MAX_MESSAGE_LENGTH} characters).', status_code=400)

    raw_lang = (request.data.get('language') or '').strip().lower()
    raw_history = request.data.get('history')
    result = generate_assistant_response(
        message=message,
        raw_history=raw_history,
        raw_lang=raw_lang,
        user=getattr(request, 'user', None),
    )
    return api_success(data=result)
