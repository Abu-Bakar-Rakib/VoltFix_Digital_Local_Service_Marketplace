from django.urls import path
from . import views

urlpatterns = [
    path('register', views.register_view),
    path('register/', views.register_view),
    path('login', views.login_view),
    path('login/', views.login_view),
    path('logout', views.logout_view),
    path('logout/', views.logout_view),
    path('refresh', views.refresh_token_view),
    path('refresh/', views.refresh_token_view),
    path('me', views.me_view),
    path('me/', views.me_view),
    path('me/avatar', views.my_avatar_view),
    path('me/avatar/', views.my_avatar_view),
    path('forgot-password', views.forgot_password_view),
    path('forgot-password/', views.forgot_password_view),
    path('reset-password', views.reset_password_view),
    path('reset-password/', views.reset_password_view),
]
