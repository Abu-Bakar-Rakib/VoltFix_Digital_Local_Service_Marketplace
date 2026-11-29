from django.urls import path
from . import views

urlpatterns = [
    path('', views.create_review),
    path('electrician/<uuid:electricianId>', views.get_electrician_reviews),
    path('electrician/<uuid:electricianId>/', views.get_electrician_reviews),
    path('<uuid:id>/reply', views.reply_to_review),
    path('<uuid:id>/report', views.report_review),
    path('disputes', views.create_dispute),
    path('disputes/', views.create_dispute),
]
