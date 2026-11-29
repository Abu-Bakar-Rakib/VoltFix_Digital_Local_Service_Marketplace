from django.urls import path
from . import views

urlpatterns = [
    path('direct', views.create_direct_booking),
    path('direct/', views.create_direct_booking),
    path('open-request', views.create_open_request),
    path('open-request/', views.create_open_request),
    path('my', views.my_bookings_list),
    path('my/', views.my_bookings_list),
    path('open-requests', views.open_requests_list),
    path('open-requests/', views.open_requests_list),
    path('<uuid:id>', views.booking_detail_view),
    path('<uuid:id>/', views.booking_detail_view),
    path('<uuid:id>/status', views.update_booking_status),
    path('<uuid:id>/cancel', views.cancel_booking),
    path('<uuid:id>/reschedule', views.reschedule_booking),
]
