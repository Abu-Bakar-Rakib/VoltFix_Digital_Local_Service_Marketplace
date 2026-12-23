from django.urls import path
from . import views

urlpatterns = [
    path('categories', views.get_categories),
    path('categories/', views.get_categories),
    path('me/profile', views.my_profile_view),
    path('me/profile/', views.my_profile_view),
    path('me/toggle-online', views.toggle_online_view),
    path('me/services', views.add_service_view),
    path('me/services/<uuid:id>', views.service_detail_view),
    path('me/availability', views.set_availability_view),
    path('me/time-off', views.add_time_off_view),
    path('me/documents', views.upload_document_view),
    path('favorites', views.favorites_list_view),
    path('favorites/', views.favorites_list_view),
    path('<uuid:id>/favorite', views.toggle_favorite_view),
    path('<uuid:id>/booked-slots', views.get_provider_booked_slots_view),
    path('<uuid:id>', views.get_profile_by_id),
    path('<uuid:id>/', views.get_profile_by_id),
]
