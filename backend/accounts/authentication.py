import datetime
import uuid
import jwt
from django.conf import settings
from django.utils import timezone as dj_timezone
from rest_framework import authentication, exceptions
from .models import RevokedToken, User


class CustomJWTAuthentication(authentication.BaseAuthentication):
    def authenticate_header(self, request):
        return 'Bearer'

    def authenticate(self, request):
        auth_header = request.headers.get('Authorization')

        # Only use the Authorization header — never fall back to the
        # refresh-token cookie here (that cookie is only valid for /auth/refresh).
        if not auth_header or not auth_header.startswith('Bearer '):
            return None

        parts = auth_header.split(' ', 1)
        if len(parts) != 2 or not parts[1].strip():
            return None
        token = parts[1].strip()

        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed('Token has expired')
        except jwt.InvalidTokenError as e:
            raise exceptions.AuthenticationFailed(f'Invalid access token: {e}')

        if payload.get('token_type') != 'access':
            raise exceptions.AuthenticationFailed('Invalid token type: access token required')

        jti = payload.get('jti')
        if jti and RevokedToken.objects.filter(jti=str(jti)).exists():
            raise exceptions.AuthenticationFailed('Token has been revoked')

        user_id = payload.get('userId') or payload.get('sub')
        if not user_id:
            raise exceptions.AuthenticationFailed('Invalid token payload')

        user = User.objects.filter(id=user_id).first()
        if not user or not user.isActive:
            raise exceptions.AuthenticationFailed('User not found or inactive')

        return (user, token)


def generate_tokens(user):
    now = datetime.datetime.now(datetime.timezone.utc)
    access_payload = {
        'token_type': 'access',
        'jti': str(uuid.uuid4()),
        'userId': str(user.id),
        'email': user.email,
        'role': user.role,
        'name': user.name,
        'exp': now + datetime.timedelta(minutes=30),
        'iat': now,
    }
    refresh_payload = {
        'token_type': 'refresh',
        'jti': str(uuid.uuid4()),
        'userId': str(user.id),
        'exp': now + datetime.timedelta(days=7),
        'iat': now,
    }
    access_token = jwt.encode(access_payload, settings.SECRET_KEY, algorithm='HS256')
    refresh_token = jwt.encode(refresh_payload, settings.SECRET_KEY, algorithm='HS256')
    return access_token, refresh_token


def blacklist_refresh_token(raw_token):
    if not raw_token:
        return False
    try:
        payload = jwt.decode(
            raw_token,
            settings.SECRET_KEY,
            algorithms=['HS256'],
            options={'verify_exp': False},
        )
    except jwt.InvalidTokenError:
        return False

    if payload.get('token_type') != 'refresh':
        return False

    jti = payload.get('jti')
    if not jti:
        return False

    exp_ts = payload.get('exp')
    expires_at = (
        datetime.datetime.fromtimestamp(exp_ts, tz=datetime.timezone.utc)
        if exp_ts
        else dj_timezone.now() + datetime.timedelta(days=7)
    )
    RevokedToken.objects.get_or_create(
        jti=str(jti),
        defaults={
            'user_id': payload.get('userId') or None,
            'expiresAt': expires_at,
        },
    )
    return True
