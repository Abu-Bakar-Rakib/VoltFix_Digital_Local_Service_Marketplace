from django.contrib import admin
from django.utils.html import format_html
from .models import Review, Dispute, Report, DisputeStatus

@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ('electrician', 'customer', 'star_rating', 'comment_snippet', 'has_reply', 'isReported', 'createdAt')
    list_filter = ('rating', 'isReported', 'createdAt')
    search_fields = ('electrician__user__name', 'customer__name', 'comment', 'replyComment')

    def star_rating(self, obj):
        stars = '★' * obj.rating + '☆' * (5 - obj.rating)
        return format_html('<span style="color: #f59e0b; font-size: 14px;">{}</span>', stars)
    star_rating.short_description = 'Rating'

    def comment_snippet(self, obj):
        return (obj.comment[:60] + '...') if len(obj.comment) > 60 else obj.comment
    comment_snippet.short_description = 'Comment'

    def has_reply(self, obj):
        return bool(obj.replyComment)
    has_reply.boolean = True
    has_reply.short_description = 'Replied'

@admin.register(Dispute)
class DisputeAdmin(admin.ModelAdmin):
    list_display = ('booking', 'raisedBy', 'status_badge', 'createdAt', 'resolvedAt')
    list_filter = ('status', 'createdAt')
    search_fields = ('booking__bookingNumber', 'raisedBy__name', 'reason', 'resolution')
    actions = ['resolve_disputes']

    def status_badge(self, obj):
        colors = {
            DisputeStatus.OPEN: '#ef4444',
            DisputeStatus.UNDER_REVIEW: '#f59e0b',
            DisputeStatus.RESOLVED: '#10b981',
            DisputeStatus.REJECTED: '#6b7280',
        }
        color = colors.get(obj.status, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: bold; font-size: 11px;">{}</span>',
            color, obj.status
        )
    status_badge.short_description = 'Dispute Status'

    @admin.action(description="Mark selected disputes as RESOLVED")
    def resolve_disputes(self, request, queryset):
        queryset.update(status=DisputeStatus.RESOLVED)

@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ('reporter', 'targetType', 'targetId', 'status', 'createdAt')
    list_filter = ('targetType', 'status', 'createdAt')
    search_fields = ('reporter__name', 'reason')
