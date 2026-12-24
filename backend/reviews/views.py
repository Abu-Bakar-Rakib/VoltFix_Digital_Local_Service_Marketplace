from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from voltfix.uploads import UploadValidationError, validate_and_save_upload
from .models import Review, Dispute, Report, DisputeStatus, ReportStatus
from .serializers import ReviewSerializer, DisputeSerializer
from bookings.models import Booking
from electricians.models import ElectricianProfile, VerificationStatus
from accounts.models import Notification

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_review(request):
    data = request.data
    booking_id = data.get('bookingId')
    booking = Booking.objects.filter(id=booking_id, customer=request.user).first()
    if not booking:
        return api_error('Booking not found or not completed by you', code='NOT_FOUND', status_code=404)

    if not booking.electrician:
        return api_error('Booking has no service provider assigned', code='BAD_REQUEST', status_code=400)

    try:
        rating = int(data.get('rating'))
    except (TypeError, ValueError):
        rating = 0
    if rating < 1 or rating > 5:
        return api_error('Please select a rating between 1 and 5 stars.', code='INVALID_RATING', status_code=400)

    review, created = Review.objects.update_or_create(
        booking=booking,
        defaults={
            'customer': request.user,
            'electrician': booking.electrician,
            'rating': rating,
            'comment': (data.get('comment') or '').strip(),
            'photos': data.get('photos', [])
        }
    )

    if booking.electrician:
        from django.db.models import Avg
        all_reviews = Review.objects.filter(electrician=booking.electrician)
        avg_rating = all_reviews.aggregate(avg=Avg('rating'))['avg'] or 5.0
        booking.electrician.ratingAverage = round(avg_rating, 2)
        booking.electrician.reviewCount = all_reviews.count()
        booking.electrician.save(update_fields=['ratingAverage', 'reviewCount'])

        if booking.electrician.user_id and booking.electrician.user_id != request.user.id:
            Notification.objects.create(
                user=booking.electrician.user,
                title=f'New {rating}-Star Review Received',
                message=f'{request.user.name} rated booking #{booking.bookingNumber} {rating}/5 stars.',
                type='REVIEW',
                entityId=str(booking.id),
                entityType='BOOKING',
            )

    return api_success(data=ReviewSerializer(review).data, message='Review submitted.', status_code=201 if created else 200)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_electrician_reviews(request, providerId):
    reviews = Review.objects.filter(electrician_id=providerId).select_related('customer').order_by('-createdAt')
    return api_success(data=ReviewSerializer(reviews, many=True).data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reply_to_review(request, id):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only service providers can reply to reviews', code='FORBIDDEN', status_code=403)

    review = Review.objects.filter(id=id, electrician=profile).first()
    if not review:
        return api_error('Review not found', code='NOT_FOUND', status_code=404)

    review.replyComment = request.data.get('reply', '')
    review.repliedAt = timezone.now()
    review.save()

    if review.customer_id and review.customer_id != request.user.id:
        Notification.objects.create(
            user=review.customer,
            title='Specialist Replied to Your Review',
            message=f'{request.user.name} replied to your review for booking #{review.booking.bookingNumber}.',
            type='REVIEW',
            entityId=str(review.booking_id),
            entityType='BOOKING',
        )

    return api_success(data=ReviewSerializer(review).data, message='Reply posted.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def report_review(request, id):
    review = Review.objects.filter(id=id).first()
    if not review:
        return api_error('Review not found', code='NOT_FOUND', status_code=404)

    review.isReported = True
    review.save()

    Report.objects.create(
        reporter=request.user,
        targetType='REVIEW',
        targetId=str(review.id),
        reason=request.data.get('reason', 'Inappropriate or fake review')
    )
    return api_success(message='Review reported for admin investigation.')

# Admin verification & dispute endpoints
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_disputes_list(request):
    if request.user.role != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)
    disputes = Dispute.objects.all().select_related('booking', 'raisedBy', 'resolvedBy')
    return api_success(data=DisputeSerializer(disputes, many=True).data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_resolve_dispute(request, id):
    if request.user.role != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    dispute = Dispute.objects.filter(id=id).first()
    if not dispute:
        return api_error('Dispute not found', code='NOT_FOUND', status_code=404)

    action = request.data.get('action', 'RESOLVE').upper()
    dispute.status = DisputeStatus.RESOLVED if action == 'RESOLVE' else DisputeStatus.REJECTED
    dispute.resolution = request.data.get('resolution', '')
    dispute.resolvedBy = request.user
    dispute.resolvedAt = timezone.now()
    dispute.save()

    res_lower = (dispute.resolution or '').lower()
    if action == 'REFUND' or 'refund' in res_lower or 'reverse' in res_lower:
        from invoices.views import reverse_booking_commission
        reverse_booking_commission(dispute.booking)

    return api_success(data=DisputeSerializer(dispute).data, message='Dispute resolved.')

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_verifications_queue(request):
    if request.user.role != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from electricians.serializers import ElectricianProfileSerializer
    profiles = ElectricianProfile.objects.filter(verificationStatus=VerificationStatus.PENDING).select_related('user').prefetch_related('documents')
    return api_success(data=ElectricianProfileSerializer(profiles, many=True).data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_review_verification(request, profileId):
    if request.user.role != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    profile = ElectricianProfile.objects.filter(id=profileId).first()
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    status = request.data.get('status', 'APPROVED').upper()
    reason = request.data.get('reason', '')

    profile.verificationStatus = status
    if reason:
        profile.rejectionReason = reason
    profile.save()
    profile.documents.update(verificationStatus=status)
    profile.user.isVerified = (status == 'APPROVED')
    profile.user.save(update_fields=['isVerified'])

    from accounts.models import Notification
    Notification.objects.create(
        user=profile.user,
        title='Verification Approved' if status == 'APPROVED' else 'Verification Update',
        message=(
            'Your service provider account has been verified! You can now sign in with your email and password.'
            if status == 'APPROVED'
            else f'Your verification was rejected. {reason}'.strip()
        ),
        type='VERIFICATION',
        entityId=str(profile.id),
        entityType='SERVICE_PROVIDER_PROFILE',
    )

    from electricians.serializers import ElectricianProfileSerializer
    return api_success(data=ElectricianProfileSerializer(profile).data, message=f"Service provider {status.lower()}.")

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_dispute(request):
    from bookings.models import Booking
    booking_id = request.data.get('bookingId')
    reason = str(request.data.get('reason') or '').strip()
    description = str(request.data.get('description') or '').strip()

    if not booking_id or not reason or not description:
        return api_error('bookingId, reason, and description are required.', code='VALIDATION_ERROR', status_code=400)

    booking = Booking.objects.filter(id=booking_id).first()
    if not booking:
        return api_error('Booking not found.', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = profile and booking.electrician_id == profile.id
    if not (is_customer or is_electrician):
        return api_error('You do not have permission to dispute this booking.', code='FORBIDDEN', status_code=403)

    evidence_urls = []
    uploaded_files = request.FILES.getlist('evidence') or request.FILES.getlist('photos')
    if uploaded_files:
        for file in uploaded_files[:5]:
            try:
                _, _, public_url = validate_and_save_upload(file, subdir='disputes', allow_pdf=True)
                evidence_urls.append(public_url)
            except UploadValidationError as exc:
                return api_error(str(exc), code=exc.code, status_code=400)

    extra_photos = request.data.get('evidencePhotos')
    if isinstance(extra_photos, list):
        for u in extra_photos:
            cleaned_u = str(u or '').strip()
            if cleaned_u.startswith('/uploads/disputes/'):
                evidence_urls.append(cleaned_u)

    if not evidence_urls:
        return api_error(
            'Please attach at least one proof image or file when filing a dispute.',
            code='EVIDENCE_REQUIRED',
            status_code=400,
        )

    dispute = Dispute.objects.create(
        booking=booking,
        raisedBy=request.user,
        reason=f'{reason} — {description}',
        evidencePhotos=evidence_urls,
        status=DisputeStatus.OPEN,
    )

    counterpart = booking.electrician.user if is_customer and booking.electrician else (booking.customer if is_electrician else None)
    if counterpart and counterpart.id != request.user.id:
        Notification.objects.create(
            user=counterpart,
            title=f'Dispute Opened on #{booking.bookingNumber}',
            message=f'{request.user.name} opened a dispute: {reason}',
            type='DISPUTE',
            entityId=str(booking.id),
            entityType='BOOKING',
        )

    return api_success(data=DisputeSerializer(dispute).data, message='Dispute filed successfully.', status_code=201)
