from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.html import format_html
from .models import User, Address, Notification, AuditLog

@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('name', 'email', 'role_badge', 'phone', 'isVerified', 'isActive', 'createdAt')
    list_filter = ('role', 'isVerified', 'isActive', 'createdAt')
    search_fields = ('name', 'email', 'phone')
    ordering = ('-createdAt',)

    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Personal Info', {'fields': ('name', 'phone', 'avatarUrl')}),
        ('Marketplace Role & Status', {'fields': ('role', 'isVerified', 'isActive')}),
        ('Permissions & Staff Status', {'fields': ('is_staff', 'is_superuser', 'groups', 'user_permissions')}),
        ('Timestamps', {'fields': ('createdAt', 'updatedAt')}),
    )
    readonly_fields = ('createdAt', 'updatedAt')

    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('email', 'name', 'password', 'role', 'phone'),
        }),
    )

    def role_badge(self, obj):
        colors = {
            User.Role.ADMIN: '#dc2626',
            User.Role.SERVICE_PROVIDER: '#2563eb',
            User.Role.CUSTOMER: '#16a34a',
        }
        color = colors.get(obj.role, '#6b7280')
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 9999px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.role
        )
    role_badge.short_description = 'Role'

@admin.register(Address)
class AddressAdmin(admin.ModelAdmin):
    list_display = ('label', 'user', 'street', 'city', 'latitude', 'longitude', 'isDefault')
    list_filter = ('city', 'isDefault')
    search_fields = ('user__name', 'user__email', 'street', 'city')

@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('title', 'user', 'type', 'isRead', 'createdAt')
    list_filter = ('type', 'isRead', 'createdAt')
    search_fields = ('title', 'message', 'user__name', 'user__email')

@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('createdAt', 'action', 'entityType', 'entityId', 'user', 'ipAddress')
    list_filter = ('action', 'entityType', 'createdAt')
    search_fields = ('action', 'entityType', 'user__name', 'user__email', 'ipAddress')
    readonly_fields = ('id', 'user', 'action', 'entityType', 'entityId', 'details', 'ipAddress', 'userAgent', 'createdAt')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
