from rest_framework import serializers
from .models import User, Address, Notification, AuditLog

class PublicUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'name', 'avatarUrl', 'role', 'isVerified']


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'id', 'name', 'email', 'phone', 'avatarUrl',
            'role', 'isVerified', 'isActive', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'isVerified', 'createdAt', 'updatedAt']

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
