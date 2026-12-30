from django.urls import path
from . import views
from reviews import views as review_views
from invoices import views as invoice_views

urlpatterns = [
    path('analytics', views.admin_analytics_view),
    path('commissions', invoice_views.admin_commissions_view),
    path('commissions/<uuid:id>/mark-paid', invoice_views.admin_settle_commission_view),
    path('commissions/<uuid:id>/settle', invoice_views.admin_settle_commission_view),
    path('commissions/<uuid:id>/waive', invoice_views.admin_waive_commission_view),
    path('providers/<uuid:profileId>/mark-paid', invoice_views.admin_settle_provider_due_view),
    path('providers/<uuid:profileId>/settle-due', invoice_views.admin_settle_provider_due_view),
    path('providers/<uuid:profileId>/waive-due', invoice_views.admin_waive_provider_due_view),
    path('users', views.admin_users_list),
    path('users/<uuid:id>/status', views.admin_toggle_user_status),
    path('verifications', review_views.admin_verifications_queue),
    path('verifications/<uuid:profileId>', review_views.admin_review_verification),
    path('disputes', review_views.admin_disputes_list),
    path('disputes/<uuid:id>/resolve', review_views.admin_resolve_dispute),
    path('audit-logs', views.admin_audit_logs),
    path('avatar', views.admin_update_avatar),
    path('categories', views.admin_categories_view),
    path('categories/<uuid:id>', views.admin_category_detail_view),
    path('bookings', views.admin_bookings_list),
    path('bookings/<uuid:id>/reassign', views.admin_reassign_booking),
    path('bookings/<uuid:id>/cancel', views.admin_cancel_booking),
    path('withdrawals', invoice_views.admin_withdrawals_list),
    path('withdrawals/<uuid:id>/review', invoice_views.admin_review_withdrawal),
    path('settings', invoice_views.admin_system_settings_view),
]

