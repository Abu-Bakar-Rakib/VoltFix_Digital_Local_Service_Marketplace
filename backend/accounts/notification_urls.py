from django.urls import path
from . import views

urlpatterns = [
    path('', views.notifications_list),
    path('<uuid:id>/read', views.notification_mark_read),
    path('read-all', views.notification_mark_all_read),
]
