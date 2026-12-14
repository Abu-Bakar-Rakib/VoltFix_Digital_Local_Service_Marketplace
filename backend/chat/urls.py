from django.urls import path
from . import views

urlpatterns = [
    path('assistant', views.ai_assistant_view),
    path('assistant/', views.ai_assistant_view),
    path('unread', views.unread_count_view),
    path('unread/', views.unread_count_view),
    path('<uuid:bookingId>', views.messages_view),
    path('<uuid:bookingId>/', views.messages_view),
    path('<uuid:bookingId>/read', views.mark_as_read),
    path('<uuid:bookingId>/read/', views.mark_as_read),
]
