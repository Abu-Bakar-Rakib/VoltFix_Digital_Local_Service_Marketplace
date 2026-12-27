from rest_framework import serializers
from accounts.serializers import PublicUserSerializer, UserSerializer
from .models import Category, ElectricianProfile, VerificationDocument, Service, AvailabilitySlot, TimeOff, Favorite

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

class ServiceSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    categoryId = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = Service
        fields = [
            'id', 'electricianProfile_id', 'categoryId', 'category', 'title',
            'description', 'pricingType', 'basePrice', 'estimatedDurationMin', 'isActive'
        ]
        read_only_fields = ['id', 'electricianProfile_id']

    def create(self, validated_data):
        cat_id = validated_data.pop('categoryId', None)
        if cat_id:
            validated_data['category_id'] = cat_id
        return super().create(validated_data)

class VerificationDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = VerificationDocument
        fields = '__all__'
        read_only_fields = ['id', 'electricianProfile', 'createdAt', 'updatedAt']

class AvailabilitySlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvailabilitySlot
        fields = '__all__'
        read_only_fields = ['id', 'electricianProfile', 'createdAt', 'updatedAt']

class TimeOffSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeOff
        fields = '__all__'
        read_only_fields = ['id', 'electricianProfile', 'createdAt', 'updatedAt']

def _sanitize_area_only(address_text, city):
    city_str = (city or 'Dhaka').strip()
    raw_addr = (address_text or '').strip()
    parts = [p.strip() for p in raw_addr.split(',') if p.strip()]
    safe_parts = [
        p for p in parts
        if not any(k in p.lower() for k in ('house', 'road', 'rd ', 'block', 'flat', 'floor', 'lane'))
    ]
    if safe_parts:
        return ', '.join(safe_parts[-2:])
    return city_str


class PublicElectricianProfileSerializer(serializers.ModelSerializer):
    """Sanitized public view for /search and public profile: excludes NID docs, email, phone, exact lat/lng, rejectionReason."""
    user = PublicUserSerializer(read_only=True)
    services = ServiceSerializer(many=True, read_only=True)
    availabilitySlots = AvailabilitySlotSerializer(many=True, read_only=True)
    timeOffs = TimeOffSerializer(many=True, read_only=True)
    distanceKm = serializers.FloatField(required=False, read_only=True)
    userId = serializers.UUIDField(source='user_id', read_only=True)

    class Meta:
        model = ElectricianProfile
        fields = [
            'id', 'userId', 'user', 'bio', 'experienceYears', 'skills',
            'serviceRadiusKm', 'addressText', 'city',
            'isOnline', 'isSuspended', 'verificationStatus', 'hourlyRate',
            'emergencyAvailable', 'ratingAverage', 'reviewCount', 'portfolioPhotos',
            'services', 'availabilitySlots', 'timeOffs', 'distanceKm',
            'createdAt', 'updatedAt'
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['addressText'] = _sanitize_area_only(instance.addressText, instance.city)
        return data


class BookingElectricianProfileSerializer(serializers.ModelSerializer):
    """Participant view for confirmed bookings: includes contact/area without exposing KYC verification documents."""
    user = UserSerializer(read_only=True)
    services = ServiceSerializer(many=True, read_only=True)
    userId = serializers.UUIDField(source='user_id', read_only=True)

    class Meta:
        model = ElectricianProfile
        fields = [
            'id', 'userId', 'user', 'bio', 'experienceYears', 'skills',
            'serviceRadiusKm', 'latitude', 'longitude', 'addressText', 'city',
            'isOnline', 'verificationStatus', 'hourlyRate',
            'emergencyAvailable', 'ratingAverage', 'reviewCount', 'portfolioPhotos',
            'services', 'createdAt', 'updatedAt'
        ]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['addressText'] = _sanitize_area_only(instance.addressText, instance.city)
        return data


class ElectricianProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    services = ServiceSerializer(many=True, read_only=True)
    availabilitySlots = AvailabilitySlotSerializer(many=True, read_only=True)
    documents = VerificationDocumentSerializer(many=True, read_only=True)
    timeOffs = TimeOffSerializer(many=True, read_only=True)
    distanceKm = serializers.FloatField(required=False, read_only=True)
    commissionDue = serializers.SerializerMethodField()
    commissionDueLimit = serializers.SerializerMethodField()
    commissionDueSuspendLimit = serializers.SerializerMethodField()
    commissionDueWarnLimit = serializers.SerializerMethodField()
    dueGraceHours = serializers.SerializerMethodField()

    class Meta:
        model = ElectricianProfile
        fields = [
            'id', 'userId', 'user', 'bio', 'experienceYears', 'skills',
            'serviceRadiusKm', 'latitude', 'longitude', 'addressText', 'city',
            'isOnline', 'verificationStatus', 'rejectionReason',
            'isSuspended', 'dueGraceDeadline', 'suspendedAt', 'suspendedReason',
            'commissionDue', 'commissionDueLimit', 'commissionDueSuspendLimit',
            'commissionDueWarnLimit', 'dueGraceHours',
            'hourlyRate', 'emergencyAvailable', 'ratingAverage', 'reviewCount', 'portfolioPhotos',
            'services', 'availabilitySlots', 'documents', 'timeOffs', 'distanceKm',
            'createdAt', 'updatedAt'
        ]
        read_only_fields = [
            'id', 'userId', 'verificationStatus', 'isSuspended', 'dueGraceDeadline', 'suspendedAt',
            'suspendedReason', 'ratingAverage', 'reviewCount', 'createdAt', 'updatedAt'
        ]

    userId = serializers.UUIDField(source='user_id', read_only=True)

    def get_commissionDue(self, instance):
        from invoices.models import CommissionLedger, CommissionStatus
        due_rows = CommissionLedger.objects.filter(electrician=instance, status=CommissionStatus.DUE)
        return round(sum(max(0.0, float(r.commissionAmount or 0.0) - float(r.settledAmount or 0.0)) for r in due_rows), 2)

    def get_commissionDueLimit(self, instance):
        from django.conf import settings
        return float(getattr(settings, 'COMMISSION_DUE_LIMIT', getattr(settings, 'COMMISSION_DUE_SUSPEND_LIMIT', 500.0)))

    def get_commissionDueSuspendLimit(self, instance):
        return self.get_commissionDueLimit(instance)

    def get_commissionDueWarnLimit(self, instance):
        from django.conf import settings
        return float(getattr(settings, 'COMMISSION_DUE_WARN_LIMIT', 400.0))

    def get_dueGraceHours(self, instance):
        from django.conf import settings
        return float(getattr(settings, 'DUE_GRACE_HOURS', 168.0))

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['addressText'] = _sanitize_area_only(instance.addressText, instance.city)
        return data
