from rest_framework import serializers
from .models import User, Address, Notification, AuditLog

class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'name', 'avatarUrl', 'role', 'isVerified']


class UserSerializer(serializers.ModelSerializer):
    isOnline = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'name', 'email', 'phone', 'avatarUrl',
            'role', 'isVerified', 'isActive', 'isOnline', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'isVerified', 'createdAt', 'updatedAt']

    def get_isOnline(self, obj):
        if getattr(obj, 'role', '') not in (User.Role.SERVICE_PROVIDER, 'ELECTRICIAN'):
            return None
        profile = getattr(obj, 'electricianProfile', None)
        if not profile:
            return None
        return bool(profile.isOnline)

class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = '__all__'
        read_only_fields = ['id', 'user', 'createdAt', 'updatedAt']

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = '__all__'
        read_only_fields = ['id', 'user', 'createdAt']

class AuditLogSerializer(serializers.ModelSerializer):
    userName = serializers.CharField(source='user.name', read_only=True)
    userEmail = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = AuditLog
        fields = '__all__'
        read_only_fields = ['id', 'createdAt']
