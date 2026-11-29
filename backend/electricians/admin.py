from django.contrib import admin
from django.utils.html import format_html
from .models import Category, ElectricianProfile, VerificationDocument, Service, AvailabilitySlot, TimeOff, Favorite, VerificationStatus

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'iconUrl', 'isActive', 'createdAt')
    prepopulated_fields = {'slug': ('name',)}
    list_filter = ('isActive',)
    search_fields = ('name', 'description')

class VerificationDocumentInline(admin.TabularInline):
    model = VerificationDocument
    extra = 0
    fields = ('documentType', 'documentNumber', 'documentUrl', 'verificationStatus', 'reviewedAt')
    readonly_fields = ('reviewedAt',)

@admin.register(ElectricianProfile)
class ElectricianProfileAdmin(admin.ModelAdmin):
    list_display = ('electrician_name', 'nid_number', 'city', 'hourlyRate', 'ratingAverage', 'reviewCount', 'isOnline_badge', 'status_badge', 'emergencyAvailable')
    list_filter = ('verificationStatus', 'isOnline', 'emergencyAvailable', 'city')
    search_fields = ('user__name', 'user__email', 'user__phone', 'city', 'addressText', 'documents__documentNumber')
    inlines = [VerificationDocumentInline]
    actions = ['approve_electricians', 'reject_electricians']

    def electrician_name(self, obj):
        return obj.user.name
    electrician_name.short_description = 'Service Provider / Specialist'

    def nid_number(self, obj):
        gov_doc = obj.documents.filter(documentType='GOVERNMENT_ID').first()
        return gov_doc.documentNumber if gov_doc else '—'
    nid_number.short_description = 'NID Number'

    def isOnline_badge(self, obj):
        color = '#16a34a' if obj.isOnline else '#9ca3af'
        text = 'ONLINE' if obj.isOnline else 'OFFLINE'
        return format_html(
            '<span style="background-color: {}; color: white; padding: 2px 7px; border-radius: 9999px; font-weight: bold; font-size: 10px;">{}</span>',
            color, text
        )
    isOnline_badge.short_description = 'Online Status'

    def status_badge(self, obj):
        colors = {
            VerificationStatus.APPROVED: '#16a34a',
            VerificationStatus.PENDING: '#eab308',
            VerificationStatus.REJECTED: '#dc2626',
        }
        color = colors.get(obj.verificationStatus, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: bold; font-size: 11px;">{}</span>',
            color, obj.verificationStatus
        )
    status_badge.short_description = 'Verification'

    @admin.action(description="Approve selected service providers")
    def approve_electricians(self, request, queryset):
        from accounts.models import User
        user_ids = list(queryset.values_list('user_id', flat=True))
        count = queryset.update(verificationStatus=VerificationStatus.APPROVED)
        User.objects.filter(id__in=user_ids).update(isVerified=True)
        VerificationDocument.objects.filter(electricianProfile__in=queryset).update(verificationStatus=VerificationStatus.APPROVED)
        self.message_user(request, f"{count} service providers successfully approved.")

    @admin.action(description="Reject selected service providers")
    def reject_electricians(self, request, queryset):
        from accounts.models import User
        user_ids = list(queryset.values_list('user_id', flat=True))
        count = queryset.update(verificationStatus=VerificationStatus.REJECTED)
        User.objects.filter(id__in=user_ids).update(isVerified=False)
        VerificationDocument.objects.filter(electricianProfile__in=queryset).update(verificationStatus=VerificationStatus.REJECTED)
        self.message_user(request, f"{count} service providers marked as rejected.")

@admin.register(VerificationDocument)
class VerificationDocumentAdmin(admin.ModelAdmin):
    list_display = ('electricianProfile', 'documentType', 'documentNumber', 'verificationStatus', 'reviewedAt', 'createdAt')
    list_filter = ('documentType', 'verificationStatus')
    search_fields = ('electricianProfile__user__name', 'documentNumber')
    actions = ['approve_documents', 'reject_documents']

    @admin.action(description="Approve selected documents")
    def approve_documents(self, request, queryset):
        queryset.update(verificationStatus=VerificationStatus.APPROVED)

    @admin.action(description="Reject selected documents")
    def reject_documents(self, request, queryset):
        queryset.update(verificationStatus=VerificationStatus.REJECTED)

@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'electricianProfile', 'pricingType', 'basePrice', 'estimatedDurationMin', 'isActive')
    list_filter = ('category', 'pricingType', 'isActive')
    search_fields = ('title', 'electricianProfile__user__name')

@admin.register(AvailabilitySlot)
class AvailabilitySlotAdmin(admin.ModelAdmin):
    list_display = ('electricianProfile', 'dayOfWeek', 'startTime', 'endTime', 'isActive')
    list_filter = ('dayOfWeek', 'isActive')

@admin.register(TimeOff)
class TimeOffAdmin(admin.ModelAdmin):
    list_display = ('electricianProfile', 'startDate', 'endDate', 'reason')
    list_filter = ('startDate',)

@admin.register(Favorite)
class FavoriteAdmin(admin.ModelAdmin):
    list_display = ('customer', 'electrician', 'createdAt')
