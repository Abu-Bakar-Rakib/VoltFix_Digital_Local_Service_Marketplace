from django.contrib import admin
from django.utils.html import format_html
from .models import Invoice, Payment, InvoiceStatus, PaymentStatus

@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ('invoiceNumber', 'booking', 'customer', 'electrician', 'totalAmount', 'status_badge', 'createdAt')
    list_filter = ('status', 'createdAt')
    search_fields = ('invoiceNumber', 'booking__bookingNumber', 'customer__name', 'electrician__user__name')
    actions = ['mark_as_paid', 'mark_as_approved']

    def status_badge(self, obj):
        colors = {
            InvoiceStatus.ISSUED: '#3b82f6',
            InvoiceStatus.APPROVED: '#8b5cf6',
            InvoiceStatus.PAID: '#10b981',
            InvoiceStatus.DISPUTED: '#ef4444',
        }
        color = colors.get(obj.status, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: bold; font-size: 11px;">{}</span>',
            color, obj.status
        )
    status_badge.short_description = 'Invoice Status'

    @admin.action(description="Mark selected invoices as PAID")
    def mark_as_paid(self, request, queryset):
        queryset.update(status=InvoiceStatus.PAID)

    @admin.action(description="Mark selected invoices as APPROVED")
    def mark_as_approved(self, request, queryset):
        queryset.update(status=InvoiceStatus.APPROVED)

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('transactionId', 'booking', 'customer', 'amount', 'currency', 'method', 'status', 'createdAt')
    list_filter = ('status', 'method', 'createdAt')
    search_fields = ('transactionId', 'booking__bookingNumber', 'customer__name')
