from django.urls import path
from . import views

urlpatterns = [
    path('<uuid:bookingId>', views.invoice_booking_dispatch),
    path('<uuid:bookingId>/', views.invoice_booking_dispatch),
    path('<uuid:bookingId>/create', views.create_invoice),
    path('<uuid:id>/approve', views.approve_invoice),
]
