import uuid
import random
from django.db import models
from django.conf import settings
from electricians.models import ElectricianProfile, Service, Category

class BookingType(models.TextChoices):
    DIRECT = 'DIRECT', 'Direct Booking'
    OPEN_REQUEST = 'OPEN_REQUEST', 'Open Request'

class BookingStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    ACCEPTED = 'ACCEPTED', 'Accepted'
    ON_THE_WAY = 'ON_THE_WAY', 'On The Way'
    IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
    COMPLETED = 'COMPLETED', 'Completed'
    CANCELLED = 'CANCELLED', 'Cancelled'
    DISPUTED = 'DISPUTED', 'Disputed'

class QuoteStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    ACCEPTED = 'ACCEPTED', 'Accepted'
    REJECTED = 'REJECTED', 'Rejected'
    WITHDRAWN = 'WITHDRAWN', 'Withdrawn'

def generate_booking_number():
    return f"VF-2026-{random.randint(1000, 9999)}"

class Booking(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bookingNumber = models.CharField(max_length=50, unique=True, default=generate_booking_number)
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='customerBookings')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    status = models.CharField(max_length=20, choices=BookingStatus.choices, default=BookingStatus.PENDING, db_index=True)
    type = models.CharField(max_length=20, choices=BookingType.choices, default=BookingType.DIRECT, db_index=True)
    isEmergency = models.BooleanField(default=False)
    problemDescription = models.TextField()
    scheduledAt = models.DateTimeField(db_index=True)
    estimatedDurationMin = models.PositiveIntegerField(default=60)
    estimatedPrice = models.FloatField(null=True, blank=True)
    addressStreet = models.CharField(max_length=255)
    addressCity = models.CharField(max_length=100)
    addressZip = models.CharField(max_length=20, blank=True, null=True)
    addressLat = models.FloatField()
    addressLng = models.FloatField()
    customerPhone = models.CharField(max_length=50)
    electricianPhone = models.CharField(max_length=50, blank=True, null=True)
    startOtp = models.CharField(max_length=6, blank=True, null=True)
    cancellationReason = models.TextField(blank=True, null=True)
    cancelledBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='cancelledBookings')
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bookings'
        verbose_name = 'Booking'
        verbose_name_plural = 'Bookings'
        ordering = ['-scheduledAt']

    def __str__(self):
        return f"{self.bookingNumber} - {self.customer.name} -> {self.status}"

class BookingPhoto(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='photos')
    photoUrl = models.TextField()
    caption = models.CharField(max_length=255, blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'booking_photos'
        verbose_name = 'Booking Photo'
        verbose_name_plural = 'Booking Photos'

class BookingStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='statusHistory')
    fromStatus = models.CharField(max_length=20, blank=True, null=True)
    toStatus = models.CharField(max_length=20)
    changedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT)
    reason = models.TextField(blank=True, null=True)
    metadata = models.JSONField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'booking_status_history'
        verbose_name = 'Booking Status History'
        verbose_name_plural = 'Booking Status Histories'
        ordering = ['createdAt']

class Quote(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='quotes')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='quotes')
    estimatedPrice = models.FloatField()
    laborCost = models.FloatField(blank=True, null=True)
    partsCost = models.FloatField(blank=True, null=True)
    estimatedDurationMin = models.PositiveIntegerField(default=60)
    note = models.TextField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=QuoteStatus.choices, default=QuoteStatus.PENDING)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'quotes'
        verbose_name = 'Quote'
        verbose_name_plural = 'Quotes'
        ordering = ['-createdAt']

    def __str__(self):
        return f"Quote ${self.estimatedPrice} on {self.booking.bookingNumber} by {self.electrician.user.name}"
