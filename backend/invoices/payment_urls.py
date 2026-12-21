from django.urls import path
from . import views

urlpatterns = [
    path('', views.process_payment),
    path('sslcommerz/init', views.sslcommerz_init),
    path('sslcommerz/init/', views.sslcommerz_init),
    path('sslcommerz/sandbox-checkout', views.sslcommerz_sandbox_checkout),
    path('sslcommerz/sandbox-checkout/', views.sslcommerz_sandbox_checkout),
    path('sslcommerz/success', views.sslcommerz_success),
    path('sslcommerz/success/', views.sslcommerz_success),
    path('sslcommerz/fail', views.sslcommerz_fail),
    path('sslcommerz/fail/', views.sslcommerz_fail),
    path('sslcommerz/cancel', views.sslcommerz_cancel),
    path('sslcommerz/cancel/', views.sslcommerz_cancel),
    path('sslcommerz/ipn', views.sslcommerz_ipn),
    path('sslcommerz/ipn/', views.sslcommerz_ipn),
    path('<uuid:id>/acknowledge', views.acknowledge_payment),
    path('<uuid:id>/acknowledge/', views.acknowledge_payment),
    path('earnings', views.get_earnings),
    path('earnings/', views.get_earnings),
    path('commission-due/pay', views.settle_provider_commission),
    path('commission-due/pay/', views.settle_provider_commission),
    path('commission-due/settle', views.settle_provider_commission),
    path('commission-due/settle/', views.settle_provider_commission),
]
