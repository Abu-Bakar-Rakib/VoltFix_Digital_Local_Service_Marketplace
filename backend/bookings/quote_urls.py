from django.urls import path
from . import views

urlpatterns = [
    path('<uuid:bookingId>', views.submit_quote),
    path('<uuid:bookingId>/', views.submit_quote),
    path('<uuid:bookingId>/accept/<uuid:quoteId>', views.accept_quote),
    path('<uuid:bookingId>/accept/<uuid:quoteId>/', views.accept_quote),
]
