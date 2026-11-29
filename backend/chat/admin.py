from django.contrib import admin
from .models import Message

@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ('booking', 'sender', 'content_snippet', 'has_attachment', 'isRead', 'createdAt')
    list_filter = ('isRead', 'createdAt')
    search_fields = ('booking__bookingNumber', 'sender__name', 'content')

    def content_snippet(self, obj):
        return (obj.content[:50] + '...') if len(obj.content) > 50 else obj.content
    content_snippet.short_description = 'Message Content'

    def has_attachment(self, obj):
        return bool(obj.attachmentUrl)
    has_attachment.boolean = True
    has_attachment.short_description = 'Attachment'
