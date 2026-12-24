import uuid
from django.db import models
from django.conf import settings
from bookings.models import Booking
from electricians.models import ElectricianProfile

class DisputeStatus(models.TextChoices):
    OPEN = 'OPEN', 'Open'
    UNDER_REVIEW = 'UNDER_REVIEW', 'Under Review'
    RESOLVED = 'RESOLVED', 'Resolved'
    REJECTED = 'REJECTED', 'Rejected'

class ReportTargetType(models.TextChoices):
    REVIEW = 'REVIEW', 'Review'
    USER = 'USER', 'User'
    SERVICE_PROVIDER = 'SERVICE_PROVIDER', 'Service Provider'
    BOOKING = 'BOOKING', 'Booking'

class ReportStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    REVIEWED = 'REVIEWED', 'Reviewed'
    DISMISSED = 'DISMISSED', 'Dismissed'

class Review(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.OneToOneField(Booking, on_delete=models.CASCADE, related_name='review')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='reviews')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='reviews')
    rating = models.PositiveSmallIntegerField(default=5)
    comment = models.TextField()
    photos = models.JSONField(blank=True, null=True)
    replyComment = models.TextField(blank=True, null=True)
    repliedAt = models.DateTimeField(blank=True, null=True)
    isReported = models.BooleanField(default=False)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'reviews'
        verbose_name = 'Customer Review'
        verbose_name_plural = 'Customer Reviews'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.rating}★ Review by {self.customer.name} on {self.electrician.user.name}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # Update electrician average rating & review count
        from django.db.models import Avg
        agg = Review.objects.filter(electrician=self.electrician).aggregate(avg=Avg('rating'), count=models.Count('id'))
        self.electrician.ratingAverage = round(agg['avg'] or 0.0, 1)
        self.electrician.reviewCount = agg['count'] or 0
        self.electrician.save(update_fields=['ratingAverage', 'reviewCount'])

class Dispute(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='disputes')
    raisedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='disputesRaised')
    reason = models.TextField()
    evidencePhotos = models.JSONField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=DisputeStatus.choices, default=DisputeStatus.OPEN)
    resolution = models.TextField(blank=True, null=True)
    resolvedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='disputesResolved')
    resolvedAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'disputes'
        verbose_name = 'Dispute'
        verbose_name_plural = 'Disputes'
        ordering = ['-createdAt']

    def __str__(self):
        return f"Dispute on {self.booking.bookingNumber} ({self.status})"

class Report(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='reportsCreated')
    targetType = models.CharField(max_length=30, choices=ReportTargetType.choices, default=ReportTargetType.REVIEW)
    targetId = models.CharField(max_length=255)
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=ReportStatus.choices, default=ReportStatus.PENDING)
    reviewedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='reportsReviewed')
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'reports'
        verbose_name = 'Report'
        verbose_name_plural = 'Reports'
        ordering = ['-createdAt']

    def __str__(self):
        return f"Report on {self.targetType} #{self.targetId} ({self.status})"
