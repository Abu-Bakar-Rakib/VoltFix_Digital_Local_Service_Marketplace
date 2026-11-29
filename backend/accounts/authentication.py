import jwt
from django.conf import settings
from rest_framework import authentication, exceptions
from .models import User

class CustomJWTAuthentication(authentication.BaseAuthentication):
    def authenticate(self, request):
        auth_header = request.headers.get('Authorization')

        # Only use the Authorization header — never fall back to the
        # refresh-token cookie here (that cookie carries a different payload
        # and is only valid for /auth/refresh, not for general API calls).
        if not auth_header or not auth_header.startswith('Bearer '):
            return None

        token = auth_header.split(' ')[1]
        if not token:
            return None

        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
            user_id = payload.get('userId') or payload.get('sub')
            if not user_id:
                raise exceptions.AuthenticationFailed('Invalid token payload')

            user = User.objects.filter(id=user_id).first()
            if not user or not user.isActive:
                raise exceptions.AuthenticationFailed('User not found or inactive')

            return (user, token)
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed('Token has expired')
        except jwt.InvalidTokenError as e:
            raise exceptions.AuthenticationFailed(f'Invalid access token: {e}')

def generate_tokens(user):
    import datetime
    now = datetime.datetime.utcnow()
    access_payload = {
        'userId': str(user.id),
        'email': user.email,
        'role': user.role,
        'name': user.name,
        'exp': now + datetime.timedelta(days=1),
        'iat': now,
    }
    refresh_payload = {
        'userId': str(user.id),
        'exp': now + datetime.timedelta(days=7),
        'iat': now,
    }
    access_token = jwt.encode(access_payload, settings.SECRET_KEY, algorithm='HS256')
    refresh_token = jwt.encode(refresh_payload, settings.SECRET_KEY, algorithm='HS256')
    return access_token, refresh_token
