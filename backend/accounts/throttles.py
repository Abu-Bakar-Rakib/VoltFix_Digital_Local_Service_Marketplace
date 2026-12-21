from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle


class LoginRateThrottle(SimpleRateThrottle):
    scope = 'login'

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        raw_email = ''
        try:
            raw_email = str(request.data.get('email') or '').strip().lower()
        except Exception:
            raw_email = ''
        return f'throttle_login:{ident}:{raw_email}'


class AiAnonMinuteThrottle(AnonRateThrottle):
    scope = 'ai_anon'


class AiAnonDailyThrottle(AnonRateThrottle):
    scope = 'ai_daily'


class AiUserThrottle(UserRateThrottle):
    scope = 'ai_user'
