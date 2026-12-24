from django.contrib import admin
from django.utils.html import format_html
from .models import Booking, BookingPhoto, BookingStatusHistory, Quote, BookingStatus

class BookingPhotoInline(admin.TabularInline):
    model = BookingPhoto
    extra = 0

class BookingStatusHistoryInline(admin.TabularInline):
    model = BookingStatusHistory
    extra = 0
    readonly_fields = ('fromStatus', 'toStatus', 'changedBy', 'reason', 'createdAt')

@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ('bookingNumber', 'customer_name', 'electrician_name', 'status_badge', 'type', 'isEmergency_badge', 'scheduledAt', 'addressCity')
    list_filter = ('status', 'type', 'isEmergency', 'addressCity', 'scheduledAt')
    search_fields = ('bookingNumber', 'customer__name', 'customer__email', 'electrician__user__name', 'problemDescription')
    inlines = [BookingPhotoInline, BookingStatusHistoryInline]
    actions = ['mark_as_completed', 'mark_as_accepted']

    def customer_name(self, obj):
        return obj.customer.name
    customer_name.short_description = 'Customer'

    def electrician_name(self, obj):
        return obj.electrician.user.name if obj.electrician else '—'
    electrician_name.short_description = 'Service Provider'

    def isEmergency_badge(self, obj):
        if obj.isEmergency:
            return format_html('<span style="background-color: #ef4444; color: white; padding: 2px 6px; border-radius: 4px; font-weight: bold; font-size: 10px;">EMERGENCY</span>')
        return 'Standard'
    isEmergency_badge.short_description = 'Emergency'

    def status_badge(self, obj):
        colors = {
            BookingStatus.PENDING: '#eab308',
            BookingStatus.ACCEPTED: '#3b82f6',
            BookingStatus.ON_THE_WAY: '#8b5cf6',
            BookingStatus.IN_PROGRESS: '#06b6d4',
            BookingStatus.COMPLETED: '#10b981',
            BookingStatus.CANCELLED: '#6b7280',
            BookingStatus.DISPUTED: '#ef4444',
        }
        color = colors.get(obj.status, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: bold; font-size: 11px;">{}</span>',
            color, obj.status
        )
    status_badge.short_description = 'Status'

    @admin.action(description="Mark selected bookings as COMPLETED")
    def mark_as_completed(self, request, queryset):
        queryset.update(status=BookingStatus.COMPLETED)

    @admin.action(description="Mark selected bookings as ACCEPTED")
    def mark_as_accepted(self, request, queryset):
        queryset.update(status=BookingStatus.ACCEPTED)

@admin.register(Quote)
class QuoteAdmin(admin.ModelAdmin):
    list_display = ('booking', 'electrician', 'estimatedPrice', 'laborCost', 'partsCost', 'status', 'createdAt')
    list_filter = ('status', 'createdAt')
    search_fields = ('booking__bookingNumber', 'electrician__user__name')
