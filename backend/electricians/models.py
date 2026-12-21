import uuid
from django.db import models
from django.conf import settings

class VerificationStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    APPROVED = 'APPROVED', 'Approved'
    REJECTED = 'REJECTED', 'Rejected'

class DocumentType(models.TextChoices):
    GOVERNMENT_ID = 'GOVERNMENT_ID', 'Government ID'
    TRADE_LICENSE = 'TRADE_LICENSE', 'Trade License'
    INSURANCE_CERTIFICATE = 'INSURANCE_CERTIFICATE', 'Insurance Certificate'
    OTHER = 'OTHER', 'Other'

class PricingType(models.TextChoices):
    FIXED = 'FIXED', 'Fixed Price'
    HOURLY = 'HOURLY', 'Hourly Rate'
    INSPECTION = 'INSPECTION', 'Inspection Fee'

class Category(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150, unique=True)
    slug = models.SlugField(max_length=150, unique=True)
    description = models.TextField(blank=True, null=True)
    iconUrl = models.CharField(max_length=255, blank=True, null=True)
    isActive = models.BooleanField(default=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'categories'
        verbose_name = 'Category'
        verbose_name_plural = 'Categories'
        ordering = ['name']

    def __str__(self):
        return self.name

class ElectricianProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='electricianProfile')
    bio = models.TextField(blank=True, null=True)
    experienceYears = models.PositiveIntegerField(default=0)
    skills = models.JSONField(default=list, blank=True)
    serviceRadiusKm = models.FloatField(default=15.0)
    latitude = models.FloatField(default=23.8103)
    longitude = models.FloatField(default=90.4125)
    addressText = models.CharField(max_length=255, blank=True, null=True)
    city = models.CharField(max_length=100, default='Dhaka')
    isOnline = models.BooleanField(default=True)
    verificationStatus = models.CharField(max_length=20, choices=VerificationStatus.choices, default=VerificationStatus.PENDING)
    rejectionReason = models.TextField(blank=True, null=True)
    isSuspended = models.BooleanField(default=False, db_index=True)
    dueGraceDeadline = models.DateTimeField(blank=True, null=True, db_index=True)
    suspendedAt = models.DateTimeField(blank=True, null=True)
    suspendedReason = models.TextField(blank=True, null=True)
    hourlyRate = models.FloatField(default=30.0)
    emergencyAvailable = models.BooleanField(default=True)
    ratingAverage = models.FloatField(default=0.0)
    reviewCount = models.PositiveIntegerField(default=0)
    portfolioPhotos = models.JSONField(default=list, blank=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'electrician_profiles'
        verbose_name = 'Service Provider Profile'
        verbose_name_plural = 'Service Provider Profiles'
        ordering = ['-ratingAverage', '-createdAt']

    def __str__(self):
        return f"{self.user.name} ({self.city}) - {self.verificationStatus}"

class VerificationDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    electricianProfile = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='documents')
    documentType = models.CharField(max_length=50, choices=DocumentType.choices, default=DocumentType.TRADE_LICENSE)
    documentUrl = models.TextField()
    documentNumber = models.CharField(max_length=100, blank=True, null=True)
    verificationStatus = models.CharField(max_length=20, choices=VerificationStatus.choices, default=VerificationStatus.PENDING)
    adminNotes = models.TextField(blank=True, null=True)
    reviewedAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'verification_documents'
        verbose_name = 'Verification Document'
        verbose_name_plural = 'Verification Documents'

    def __str__(self):
        return f"{self.electricianProfile.user.name} - {self.documentType} ({self.verificationStatus})"

class Service(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    electricianProfile = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='services')
    category = models.ForeignKey(Category, on_delete=models.RESTRICT, related_name='services')
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    pricingType = models.CharField(max_length=20, choices=PricingType.choices, default=PricingType.FIXED)
    basePrice = models.FloatField()
    estimatedDurationMin = models.PositiveIntegerField(default=60)
    isActive = models.BooleanField(default=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'services'
        verbose_name = 'Service'
        verbose_name_plural = 'Services'

    def __str__(self):
        return f"{self.title} (${self.basePrice}) - {self.electricianProfile.user.name}"

class AvailabilitySlot(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    electricianProfile = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='availabilitySlots')
    dayOfWeek = models.IntegerField(help_text="0=Sunday, 1=Monday ... 6=Saturday")
    startTime = models.CharField(max_length=10, default="09:00")
    endTime = models.CharField(max_length=10, default="18:00")
    isActive = models.BooleanField(default=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'availability_slots'
        verbose_name = 'Availability Slot'
        verbose_name_plural = 'Availability Slots'

    def __str__(self):
        return f"Day {self.dayOfWeek} ({self.startTime}-{self.endTime}) - {self.electricianProfile.user.name}"

class TimeOff(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    electricianProfile = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='timeOffs')
    startDate = models.DateTimeField()
    endDate = models.DateTimeField()
    reason = models.CharField(max_length=255, blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'time_off'
        verbose_name = 'Time Off'
        verbose_name_plural = 'Time Off Records'

    def __str__(self):
        return f"{self.electricianProfile.user.name}: {self.startDate} to {self.endDate}"

class Favorite(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='favorites')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.CASCADE, related_name='favoritedBy')
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'favorites'
        verbose_name = 'Favorite'
        verbose_name_plural = 'Favorites'
        unique_together = ('customer', 'electrician')

    def __str__(self):
        return f"{self.customer.name} favorited {self.electrician.user.name}"
