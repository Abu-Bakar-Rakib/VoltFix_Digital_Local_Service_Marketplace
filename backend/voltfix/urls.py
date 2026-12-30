from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.http import JsonResponse, HttpResponseRedirect
from django.utils import timezone
from voltfix.uploads import serve_protected_upload

# Customize Admin Site Branding
admin.site.site_header = "⚡ VoltFix Administration"
admin.site.site_title = "VoltFix Admin Portal"
admin.site.index_title = "VoltFix Household & Commercial Services Marketplace"

def health_check(request):
    return JsonResponse({
        "status": "healthy",
        "timestamp": timezone.now().isoformat(),
        "service": "VoltFix Django Marketplace API",
        "framework": "Django 5.2 / DRF"
    })

def api_root(request):
    return JsonResponse({
        "status": "online",
        "service": "VoltFix Django Marketplace API",
        "framework": "Django 5.2 / DRF",
        "timestamp": timezone.now().isoformat(),
        "endpoints": {
            "health": "/api/health",
            "auth": "/api/auth/",
            "serviceProviders": "/api/service-providers/",
            "search": "/api/search/",
            "bookings": "/api/bookings/",
            "quotes": "/api/quotes/",
            "invoices": "/api/invoices/",
            "payments": "/api/payments/",
            "reviews": "/api/reviews/",
            "chat": "/api/chat/",
            "admin": "/admin/"
        }
    })

def root_redirect(request):
    return HttpResponseRedirect('/admin/')

urlpatterns = [
    path('', root_redirect),
    path('admin/', admin.site.urls),
    path('api', api_root),
    path('api/', api_root),
    path('api/health', health_check),
    path('api/health/', health_check),
    path('api/auth/', include('accounts.urls')),
    path('api/notifications/', include('accounts.notification_urls')),
    path('api/admin/', include('accounts.admin_urls')),
    path('api/service-providers/', include('electricians.urls')),
    path('api/electricians/', include('electricians.urls')),
    path('api/search', include('electricians.search_urls')),
    path('api/search/', include('electricians.search_urls')),
    path('api/bookings/', include('bookings.urls')),
    path('api/quotes/', include('bookings.quote_urls')),
    path('api/invoices/', include('invoices.urls')),
    path('api/payments', include('invoices.payment_urls')),
    path('api/payments/', include('invoices.payment_urls')),
    path('api/reviews/', include('reviews.urls')),
    path('api/chat/', include('chat.urls')),
    path('uploads/<path:path>', serve_protected_upload),
]


def custom_404(request, exception=None):
    return JsonResponse(
        {
            'success': False,
            'error': {'code': 'NOT_FOUND', 'message': 'Requested resource was not found.'},
        },
        status=404,
    )


def custom_500(request):
    return JsonResponse(
        {
            'success': False,
            'error': {'code': 'SERVER_ERROR', 'message': 'An internal server error occurred.'},
        },
        status=500,
    )


handler404 = 'voltfix.urls.custom_404'
handler500 = 'voltfix.urls.custom_500'
