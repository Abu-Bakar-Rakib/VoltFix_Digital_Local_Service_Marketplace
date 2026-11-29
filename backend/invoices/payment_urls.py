from django.urls import path
from . import views

urlpatterns = [
    path('', views.process_payment),
    path('<uuid:id>/acknowledge', views.acknowledge_payment),
    path('<uuid:id>/acknowledge/', views.acknowledge_payment),
    path('earnings', views.get_earnings),
    path('earnings/', views.get_earnings),
]
