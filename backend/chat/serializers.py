from rest_framework import serializers
from accounts.serializers import UserSerializer
from .models import Message

class MessageSerializer(serializers.ModelSerializer):
    sender = UserSerializer(read_only=True)
    senderId = serializers.UUIDField(source='sender_id', read_only=True)
    bookingId = serializers.UUIDField(source='booking_id', read_only=True)

    class Meta:
        model = Message
        fields = [
            'id', 'booking_id', 'bookingId', 'senderId', 'sender', 'content',
            'attachmentUrl', 'attachmentType', 'isRead', 'readAt', 'createdAt'
        ]
        read_only_fields = ['id', 'booking_id', 'bookingId', 'senderId', 'createdAt']
