from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from .models import Review, Dispute, Report, DisputeStatus, ReportStatus
from .serializers import ReviewSerializer, DisputeSerializer
from bookings.models import Booking
from electricians.models import ElectricianProfile, VerificationStatus

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_review(request):
    data = request.data
    booking_id = data.get('bookingId')
    booking = Booking.objects.filter(id=booking_id, customer=request.user).first()
    if not booking:
        return api_error('Booking not found or not completed by you', code='NOT_FOUND', status_code=404)

    if not booking.electrician:
        return api_error('Booking has no electrician assigned', code='BAD_REQUEST', status_code=400)

    review, created = Review.objects.update_or_create(
        booking=booking,
        defaults={
            'customer': request.user,
            'electrician': booking.electrician,
            'rating': int(data.get('rating', 5)),
            'comment': data.get('comment', ''),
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

    return api_success(data=ReviewSerializer(review).data, message='Review submitted.', status_code=201 if created else 200)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_electrician_reviews(request, electricianId):
    reviews = Review.objects.filter(electrician_id=electricianId).select_related('customer').order_by('-createdAt')
    return api_success(data=ReviewSerializer(reviews, many=True).data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reply_to_review(request, id):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only electricians can reply to reviews', code='FORBIDDEN', status_code=403)

    review = Review.objects.filter(id=id, electrician=profile).first()
    if not review:
        return api_error('Review not found', code='NOT_FOUND', status_code=404)

    review.replyComment = request.data.get('reply', '')
    review.repliedAt = timezone.now()
    review.save()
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
        return api_error('Electrician profile not found', code='NOT_FOUND', status_code=404)

    status = request.data.get('status', 'APPROVED').upper()
    reason = request.data.get('reason', '')

    profile.verificationStatus = status
    if reason:
        profile.rejectionReason = reason
    profile.save()
    profile.documents.update(verificationStatus=status)
    profile.user.isVerified = (status == 'APPROVED')
    profile.user.save(update_fields=['isVerified'])

    from electricians.serializers import ElectricianProfileSerializer
    return api_success(data=ElectricianProfileSerializer(profile).data, message=f"Electrician {status.lower()}.")
