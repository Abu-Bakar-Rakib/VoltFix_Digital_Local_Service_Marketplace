from rest_framework import serializers
from accounts.serializers import UserSerializer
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

class ElectricianProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    services = ServiceSerializer(many=True, read_only=True)
    availabilitySlots = AvailabilitySlotSerializer(many=True, read_only=True)
    documents = VerificationDocumentSerializer(many=True, read_only=True)
    timeOffs = TimeOffSerializer(many=True, read_only=True)
    distanceKm = serializers.FloatField(required=False, read_only=True)

    class Meta:
        model = ElectricianProfile
        fields = [
            'id', 'userId', 'user', 'bio', 'experienceYears', 'skills',
            'serviceRadiusKm', 'latitude', 'longitude', 'addressText', 'city',
            'isOnline', 'verificationStatus', 'rejectionReason', 'hourlyRate',
            'emergencyAvailable', 'ratingAverage', 'reviewCount', 'portfolioPhotos',
            'services', 'availabilitySlots', 'documents', 'timeOffs', 'distanceKm',
            'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'userId', 'verificationStatus', 'ratingAverage', 'reviewCount', 'createdAt', 'updatedAt']

    userId = serializers.UUIDField(source='user_id', read_only=True)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        city = (instance.city or 'Dhaka').strip()
        raw_addr = (instance.addressText or '').strip()
        # Public profiles/cards must show area/city only, never House/Road/Block details
        parts = [p.strip() for p in raw_addr.split(',') if p.strip()]
        safe_parts = [
            p for p in parts
            if not any(k in p.lower() for k in ('house', 'road', 'rd ', 'block', 'flat', 'floor', 'lane'))
        ]
        if safe_parts:
            data['addressText'] = ', '.join(safe_parts[-2:])
        else:
            data['addressText'] = city
        return data
