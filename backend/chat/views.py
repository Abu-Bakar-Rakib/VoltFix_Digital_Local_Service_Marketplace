from django.utils import timezone
from django.db.models import Q, Count
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from voltfix.response import api_success, api_error
from .models import Message
from .serializers import MessageSerializer
from bookings.models import Booking, BookingStatus
from accounts.models import Notification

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
        from django.core.files.storage import default_storage
        file_path = default_storage.save(f"chat/{file.name}", file)
        attachment_url = f"/uploads/{file_path}"
        attachment_type = file.content_type

    msg = Message.objects.create(
        booking=booking,
        sender=request.user,
        content=content or 'Attached file',
        attachmentUrl=attachment_url,
        attachmentType=attachment_type
    )

    recipient = booking.electrician.user if is_customer and booking.electrician else (booking.customer if is_electrician else None)
    if recipient and recipient.id != request.user.id:
        Notification.objects.create(
            user=recipient,
            title=f'New Message on #{booking.bookingNumber}',
            message=f'{request.user.name}: {(content or "Sent an attachment")[:100]}',
            type='CHAT_MESSAGE',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=MessageSerializer(msg).data, message='Message sent.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_as_read(request, bookingId):
    Message.objects.filter(booking_id=bookingId).exclude(sender=request.user).update(isRead=True, readAt=timezone.now())
    return api_success(message='Messages marked as read.')
