import uuid
from django.db import models
from django.conf import settings
from bookings.models import Booking

class Message(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='messages')
    content = models.TextField()
    attachmentUrl = models.TextField(blank=True, null=True)
    attachmentType = models.CharField(max_length=50, blank=True, null=True)
    isRead = models.BooleanField(default=False)
    readAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'messages'
        verbose_name = 'Chat Message'
        verbose_name_plural = 'Chat Messages'
        ordering = ['createdAt']

    def __str__(self):
        return f"{self.sender.name}: {self.content[:30]} on {self.booking.bookingNumber}"
