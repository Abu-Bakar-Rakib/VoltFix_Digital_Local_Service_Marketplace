import logging
from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from voltfix.uploads import UploadValidationError, validate_and_save_upload
from .models import User, Notification, AuditLog, RevokedToken
from .serializers import UserSerializer, NotificationSerializer, AuditLogSerializer
from .authentication import generate_tokens, blacklist_refresh_token
from .throttles import LoginRateThrottle

logger = logging.getLogger(__name__)


VALID_COOKIE_ROLES = ('CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN')


def _normalize_role(role):
    cleaned = str(role or '').strip().upper()
    if cleaned == 'ELECTRICIAN':
        return User.Role.SERVICE_PROVIDER
    return cleaned


def _refresh_cookie_name(role):
    cleaned = _normalize_role(role)
    return f'refreshToken_{cleaned}' if cleaned in VALID_COOKIE_ROLES else None


def _decode_refresh_user_id(raw_token):
    import jwt
    if not raw_token:
        return None
    try:
        payload = jwt.decode(
            raw_token,
            settings.SECRET_KEY,
            algorithms=['HS256'],
            options={'verify_exp': False},
        )
        if payload.get('token_type') != 'refresh':
            return None
        return str(payload.get('userId') or '') or None
    except Exception:
        return None


def _set_refresh_cookie(response, refresh_token, request=None, role=None, set_generic=True):
    is_secure = (not settings.DEBUG) or bool(request and request.is_secure())
    cookie_kwargs = {
        'httponly': True,
        'secure': is_secure,
        'samesite': 'Lax',
        'path': '/',
        'max_age': 7 * 24 * 3600,
    }
    if set_generic:
        response.set_cookie('refreshToken', refresh_token, **cookie_kwargs)
    role_cookie = _refresh_cookie_name(role)
    if role_cookie:
        response.set_cookie(role_cookie, refresh_token, **cookie_kwargs)


def _clear_cookie_everywhere(response, name):
    response.delete_cookie(name, path='/', samesite='Lax')
    response.delete_cookie(name, path='/')
    response.delete_cookie(name)


def _is_own_uploaded_avatar(user, avatar_url):
    cleaned = str(avatar_url or '').strip()
    if not cleaned:
        return False
    # Block arbitrary external URLs; allow only user's existing uploaded /uploads/avatars/ asset
    return cleaned.startswith('/uploads/avatars/') and cleaned == (user.avatarUrl or '')


@api_view(['POST'])
@permission_classes([AllowAny])
def register_view(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    name = data.get('name', '').strip()
    password = str(data.get('password') or '')
    requested_role = _normalize_role(data.get('role') or User.Role.CUSTOMER)
    phone = data.get('phone', '')

    if requested_role not in (User.Role.CUSTOMER, User.Role.SERVICE_PROVIDER):
        return api_error(
            'Public registration is only permitted for customer or service provider accounts.',
            code='FORBIDDEN_ROLE',
            status_code=403,
        )

    if not email or not password or not name:
        return api_error('Name, email, and password are required', code='VALIDATION_ERROR', status_code=400)

    try:
        validate_password(password)
    except DjangoValidationError as exc:
        return api_error(' '.join(exc.messages), code='WEAK_PASSWORD', status_code=400)

    if User.objects.filter(email=email).exists():
        return api_error('User with this email already exists', code='EMAIL_EXISTS', status_code=409)

    user = User.objects.create_user(
        email=email,
        password=password,
        name=name,
        phone=phone,
        role=requested_role,
        isVerified=(requested_role != User.Role.SERVICE_PROVIDER),
        is_staff=False,
        is_superuser=False,
    )

    # Auto-create ElectricianProfile when registering as a service provider
    if user.role == User.Role.SERVICE_PROVIDER:
        from electricians.models import ElectricianProfile, VerificationDocument, DocumentType
        import json

        nid_number = str(data.get('nidNumber') or data.get('nid') or '').strip()
        avatar_file = request.FILES.get('avatar')
        nid_front_file = request.FILES.get('nidFront')
        nid_back_file = request.FILES.get('nidBack')
        selfie_file = request.FILES.get('selfie')
        if not nid_number:
            user.delete()
            return api_error('NID number is required for service providers.', code='VALIDATION_ERROR', status_code=400)

        kyc_urls = {'avatar': '', 'nidFront': '', 'nidBack': '', 'selfie': ''}
        for field_key, file_obj, subdir, allow_pdf in [
            ('avatar', avatar_file, 'avatars', False),
            ('nidFront', nid_front_file, 'kyc', True),
            ('nidBack', nid_back_file, 'kyc', True),
            ('selfie', selfie_file, 'kyc', False),
        ]:
            if file_obj:
                try:
                    _, _, public_url = validate_and_save_upload(file_obj, subdir=subdir, allow_pdf=allow_pdf)
                    kyc_urls[field_key] = public_url
                except UploadValidationError as exc:
                    user.delete()
                    return api_error(str(exc), code=exc.code, status_code=400)

        if kyc_urls['avatar'] or kyc_urls['selfie']:
            user.avatarUrl = kyc_urls['avatar'] or kyc_urls['selfie']
            user.save(update_fields=['avatarUrl'])

        raw_skills = data.get('skills', [])
        if isinstance(raw_skills, str):
            try:
                parsed_skills = json.loads(raw_skills)
                skills_list = parsed_skills if isinstance(parsed_skills, list) else [s.strip() for s in raw_skills.split(',') if s.strip()]
            except Exception:
                skills_list = [s.strip() for s in raw_skills.split(',') if s.strip()]
        elif isinstance(raw_skills, list):
            skills_list = raw_skills
        else:
            skills_list = []

        try:
            hourly_rate = float(data.get('hourlyRate', 350.0))
        except (TypeError, ValueError):
            hourly_rate = 350.0
        if hourly_rate < 100:
            user.delete()
            return api_error('Hourly rate must be at least ৳100.', code='VALIDATION_ERROR', status_code=400)

        profile = ElectricianProfile.objects.create(
            user=user,
            experienceYears=int(data.get('experienceYears', 0)),
            city=data.get('city', 'Dhaka'),
            hourlyRate=hourly_rate,
            skills=skills_list,
            verificationStatus='PENDING',
        )

        cat_ref = str(data.get('categoryId') or '').strip()
        if cat_ref:
            from electricians.models import Category, Service
            import uuid as _uuid
            cat_obj = None
            try:
                _uuid.UUID(cat_ref)
                cat_obj = Category.objects.filter(id=cat_ref).first()
            except ValueError:
                cat_obj = Category.objects.filter(slug=cat_ref).first()
            if cat_obj:
                Service.objects.create(
                    electricianProfile=profile,
                    category=cat_obj,
                    title=cat_obj.name,
                    description=f'{cat_obj.name} specialist service',
                    basePrice=hourly_rate,
                    estimatedDurationMin=60,
                    isActive=True,
                )
        VerificationDocument.objects.create(
            electricianProfile=profile,
            documentType=DocumentType.GOVERNMENT_ID,
            documentNumber=nid_number,
            documentUrl=kyc_urls['nidFront'] or user.avatarUrl or '',
            adminNotes='NID Front' if kyc_urls['nidFront'] else '',
            verificationStatus='PENDING'
        )
        if kyc_urls['nidBack']:
            VerificationDocument.objects.create(
                electricianProfile=profile,
                documentType=DocumentType.GOVERNMENT_ID,
                documentNumber=nid_number,
                documentUrl=kyc_urls['nidBack'],
                adminNotes='NID Back',
                verificationStatus='PENDING'
            )
        if kyc_urls['selfie']:
            VerificationDocument.objects.create(
                electricianProfile=profile,
                documentType=DocumentType.OTHER,
                documentNumber='',
                documentUrl=kyc_urls['selfie'],
                adminNotes='Provider Selfie',
                verificationStatus='PENDING'
            )
        trade_license = str(data.get('tradeLicenseNumber') or data.get('tradeLicense') or '').strip()
        if trade_license:
            VerificationDocument.objects.create(
                electricianProfile=profile,
                documentType=DocumentType.TRADE_LICENSE,
                documentNumber=trade_license,
                documentUrl='',
                verificationStatus='PENDING'
            )

    if user.role == User.Role.SERVICE_PROVIDER:
        return api_success(
            data={
                'user': UserSerializer(user).data,
                'accessToken': None,
                'requiresAdminVerification': True,
            },
            message='Registration submitted. Your account is pending admin verification.',
            status_code=201
        )

    access_token, refresh_token = generate_tokens(user)
    res = api_success(
        data={
            'user': UserSerializer(user).data,
            'accessToken': access_token,
        },
        message='Registration successful.',
        status_code=201
    )
    _set_refresh_cookie(res, refresh_token, request, role=user.role)
    return res

@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginRateThrottle])
def login_view(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return api_error('Email and password required', code='VALIDATION_ERROR', status_code=400)

    user = User.objects.filter(email=email).first()
    if not user or not user.check_password(password):
        return api_error('Invalid email or password', code='INVALID_CREDENTIALS', status_code=401)

    if not user.isActive:
        return api_error('Invalid email or password', code='INVALID_CREDENTIALS', status_code=401)

    if _normalize_role(user.role) == User.Role.SERVICE_PROVIDER:
        profile = getattr(user, 'electricianProfile', None)
        if not profile or profile.verificationStatus == 'PENDING':
            return api_error(
                'Your service provider account is pending admin verification. Please wait for approval.',
                code='PENDING_VERIFICATION',
                status_code=403
            )
        if profile.verificationStatus == 'REJECTED':
            reason = f" Reason: {profile.rejectionReason}" if profile.rejectionReason else ''
            return api_error(
                f'Your service provider verification was rejected.{reason}',
                code='VERIFICATION_REJECTED',
                status_code=403
            )

    access_token, refresh_token = generate_tokens(user)
    res = api_success(
        data={
            'user': UserSerializer(user).data,
            'accessToken': access_token,
        },
        message='Login successful.'
    )
    _set_refresh_cookie(res, refresh_token, request, role=user.role)
    return res

@api_view(['POST'])
@permission_classes([AllowAny])
def logout_view(request):
    req_role = _normalize_role(request.data.get('role') or request.headers.get('X-VoltFix-Role') or '')
    body_refresh = request.data.get('refreshToken')
    generic_refresh = request.COOKIES.get('refreshToken')
    res = api_success(data=None, message='Logged out successfully.')

    if req_role in VALID_COOKIE_ROLES:
        role_cookie = _refresh_cookie_name(req_role)
        role_refresh = request.COOKIES.get(role_cookie)
        blacklist_refresh_token(role_refresh)
        blacklist_refresh_token(body_refresh)
        _clear_cookie_everywhere(res, role_cookie)
        if req_role == User.Role.SERVICE_PROVIDER:
            legacy_refresh = request.COOKIES.get('refreshToken_ELECTRICIAN')
            blacklist_refresh_token(legacy_refresh)
            _clear_cookie_everywhere(res, 'refreshToken_ELECTRICIAN')

        role_uid = _decode_refresh_user_id(role_refresh)
        generic_uid = _decode_refresh_user_id(generic_refresh)
        if generic_refresh and (not role_uid or generic_uid == role_uid):
            blacklist_refresh_token(generic_refresh)
            _clear_cookie_everywhere(res, 'refreshToken')
    else:
        raw_refresh = generic_refresh or body_refresh
        blacklist_refresh_token(raw_refresh)
        blacklist_refresh_token(body_refresh)
        _clear_cookie_everywhere(res, 'refreshToken')
        target_uid = _decode_refresh_user_id(raw_refresh)
        for r in (*VALID_COOKIE_ROLES, 'ELECTRICIAN'):
            rc = f'refreshToken_{r}'
            rc_val = request.COOKIES.get(rc)
            if rc_val and (not target_uid or _decode_refresh_user_id(rc_val) == target_uid):
                blacklist_refresh_token(rc_val)
                _clear_cookie_everywhere(res, rc)

    return res

@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password_view(request):
    from django.core.signing import TimestampSigner
    email = str(request.data.get('email') or '').strip().lower()
    if not email:
        return api_error('Email is required.', code='VALIDATION_ERROR', status_code=400)

    user = User.objects.filter(email=email).first()
    if user:
        signer = TimestampSigner()
        reset_token = signer.sign(str(user.id))
        reset_url = f"{getattr(settings, 'FRONTEND_URL', 'http://localhost:5173')}/reset-password?token={reset_token}"
        try:
            send_mail(
                subject='VoltFix Password Reset Request',
                message=f'Use this link to reset your VoltFix password (expires in 15 minutes): {reset_url}',
                from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@voltfix.local'),
                recipient_list=[user.email],
                fail_silently=True,
            )
        except Exception:
            logger.exception('Failed to dispatch password reset email for user_id=%s', user.id)
        if settings.DEBUG:
            logger.info('Password reset generated for user_id=%s token=%s', user.id, reset_token)

    return api_success(
        data=None,
        message='If an account exists with that email, a password reset link has been sent.'
    )

@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password_view(request):
    from django.core.signing import TimestampSigner, BadSignature, SignatureExpired
    token = str(request.data.get('token') or '').strip()
    new_password = str(request.data.get('newPassword') or '')
    if not token or not new_password:
        return api_error('Valid token and new password are required.', code='VALIDATION_ERROR', status_code=400)

    signer = TimestampSigner()
    try:
        user_id = signer.unsign(token, max_age=900)
    except SignatureExpired:
        return api_error('Reset token has expired. Please request a new one.', code='TOKEN_EXPIRED', status_code=400)
    except BadSignature:
        return api_error('Invalid password reset token.', code='INVALID_TOKEN', status_code=400)

    user = User.objects.filter(id=user_id).first()
    if not user:
        return api_error('User not found.', code='NOT_FOUND', status_code=404)

    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        return api_error(' '.join(exc.messages), code='WEAK_PASSWORD', status_code=400)

    user.set_password(new_password)
    user.save(update_fields=['password'])
    return api_success(message='Password has been reset successfully. You can now sign in.')

@api_view(['POST'])
@permission_classes([AllowAny])
def refresh_token_view(request):
    import jwt

    req_role = _normalize_role(request.data.get('role') or request.headers.get('X-VoltFix-Role') or '')
    if req_role and req_role not in VALID_COOKIE_ROLES:
        return api_error('Invalid role requested for token refresh', code='INVALID_REFRESH_TOKEN', status_code=401)

    role_cookie_name = _refresh_cookie_name(req_role) if req_role else None
    token = (
        (request.COOKIES.get(role_cookie_name) if role_cookie_name else None)
        or (request.COOKIES.get('refreshToken_ELECTRICIAN') if req_role == User.Role.SERVICE_PROVIDER else None)
        or request.COOKIES.get('refreshToken')
        or request.data.get('refreshToken')
    )
    if not token:
        return api_error('Refresh token required', code='MISSING_REFRESH_TOKEN', status_code=401)

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
    except Exception:
        return api_error('Invalid or expired refresh token', code='INVALID_REFRESH_TOKEN', status_code=401)

    if payload.get('token_type') != 'refresh':
        return api_error('Invalid token type: refresh token required', code='INVALID_REFRESH_TOKEN', status_code=401)

    jti = payload.get('jti')
    if not jti or RevokedToken.objects.filter(jti=str(jti)).exists():
        return api_error('Refresh token has been revoked or reused', code='TOKEN_REVOKED', status_code=401)

    user_id = payload.get('userId')
    user = User.objects.filter(id=user_id, isActive=True).first()
    if not user:
        return api_error('User not found or inactive', code='USER_NOT_FOUND', status_code=401)

    if req_role and _normalize_role(user.role) != req_role:
        return api_error('Refresh token does not match active panel role', code='INVALID_REFRESH_TOKEN', status_code=401)

    blacklist_refresh_token(token)
    access_token, refresh_token = generate_tokens(user)
    generic_cookie = request.COOKIES.get('refreshToken')
    generic_uid = _decode_refresh_user_id(generic_cookie)
    should_update_generic = (not req_role) or (not generic_cookie) or (generic_uid == str(user.id))

    res = api_success(data={'accessToken': access_token}, message='Token refreshed successfully.')
    _set_refresh_cookie(
        res,
        refresh_token,
        request,
        role=user.role,
        set_generic=should_update_generic,
    )
    return res

@api_view(['GET', 'PATCH', 'PUT'])
@permission_classes([IsAuthenticated])
def me_view(request):
    if request.method in ('PATCH', 'PUT'):
        name = request.data.get('name')
        phone = request.data.get('phone')
        update_fields = []
        if name is not None:
            cleaned_name = str(name).strip()
            if not cleaned_name:
                return api_error('Name cannot be empty.', code='VALIDATION_ERROR', status_code=400)
            request.user.name = cleaned_name
            update_fields.append('name')
        if phone is not None:
            request.user.phone = str(phone).strip()
            update_fields.append('phone')
        if update_fields:
            request.user.save(update_fields=update_fields)
        return api_success(data=UserSerializer(request.user).data, message='Profile updated successfully.')

    return api_success(data=UserSerializer(request.user).data)

@api_view(['POST', 'DELETE'])
@permission_classes([IsAuthenticated])
def my_avatar_view(request):
    from django.core.files.storage import default_storage

    if request.method == 'DELETE':
        old_url = request.user.avatarUrl or ''
        if old_url.startswith('/uploads/'):
            rel_path = old_url[len('/uploads/'):]
            if default_storage.exists(rel_path):
                default_storage.delete(rel_path)
        request.user.avatarUrl = ''
        request.user.save(update_fields=['avatarUrl'])
        return api_success(data=UserSerializer(request.user).data, message='Profile picture deleted.')

    if 'avatar' in request.FILES:
        file = request.FILES['avatar']
        try:
            _, _, public_url = validate_and_save_upload(file, subdir='avatars', allow_pdf=False)
            request.user.avatarUrl = public_url
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)
    elif request.data.get('avatarUrl'):
        avatar_url = str(request.data.get('avatarUrl')).strip()
        if not _is_own_uploaded_avatar(request.user, avatar_url):
            return api_error(
                'External avatar URLs are not allowed. Please upload a JPG, PNG, or WebP image file.',
                code='INVALID_AVATAR_URL',
                status_code=400,
            )
        request.user.avatarUrl = avatar_url
    else:
        return api_error('Please provide an image file.', code='VALIDATION_ERROR', status_code=400)

    request.user.save(update_fields=['avatarUrl'])
    return api_success(data=UserSerializer(request.user).data, message='Profile picture updated successfully.')

# Notifications
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def notifications_list(request):
    from bookings.scheduling import dispatch_scheduled_job_reminders
    dispatch_scheduled_job_reminders(user=request.user)
    notifications = Notification.objects.filter(user=request.user).exclude(type='CHAT_MESSAGE')
    return api_success(data=NotificationSerializer(notifications, many=True).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def notification_mark_read(request, id):
    notif = Notification.objects.filter(id=id, user=request.user).first()
    if not notif:
        return api_error('Notification not found', code='NOT_FOUND', status_code=404)
    notif.isRead = True
    notif.readAt = timezone.now()
    notif.save()
    return api_success(data=NotificationSerializer(notif).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def notification_mark_all_read(request):
    Notification.objects.filter(user=request.user, isRead=False).update(isRead=True, readAt=timezone.now())
    return api_success(message='All notifications marked as read.')

# Admin APIs
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_analytics_view(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from datetime import timedelta, timezone as dt_timezone
    from collections import defaultdict
    from django.db.models import Q
    from django.utils import timezone as dj_timezone

    verified_users_qs = User.objects.filter(
        ~Q(role__in=[User.Role.SERVICE_PROVIDER, 'ELECTRICIAN']) | Q(electricianProfile__verificationStatus='APPROVED')
    )
    total_users = verified_users_qs.count()
    total_customers = verified_users_qs.filter(role=User.Role.CUSTOMER).count()
    total_service_providers = verified_users_qs.filter(role__in=[User.Role.SERVICE_PROVIDER, 'ELECTRICIAN']).count()

    from electricians.models import ElectricianProfile
    from bookings.models import Booking
    from bookings.views import expire_stale_pending_bookings
    from invoices.models import Invoice, Payment
    from reviews.models import Dispute

    expire_stale_pending_bookings()

    pending_verifications = ElectricianProfile.objects.filter(verificationStatus='PENDING').count()
    open_disputes = Dispute.objects.filter(status__in=['OPEN', 'UNDER_REVIEW']).count()

    bd_tz = dt_timezone(timedelta(hours=6))
    now_bd = dj_timezone.now().astimezone(bd_tz)
    today_bd = now_bd.date()

    raw_view = (request.query_params.get('view') or 'all').lower().strip()
    view_mode = raw_view if raw_view in ('all', 'day', 'month', 'year') else 'all'

    try:
        selected_year = int(request.query_params.get('year')) if request.query_params.get('year') else None
    except (TypeError, ValueError):
        selected_year = None

    try:
        raw_month = int(request.query_params.get('month')) if request.query_params.get('month') else None
        selected_month = raw_month if raw_month and 1 <= raw_month <= 12 else None
    except (TypeError, ValueError):
        selected_month = None

    chart_year = selected_year or now_bd.year

    # Preload relevant rows once for accurate UTC+6 day/month/year bucketing
    all_bookings = list(
        Booking.objects.select_related('category', 'service__category').only(
            'id', 'status', 'createdAt', 'category__name', 'service__category__name'
        )
    )
    all_paid_payments = list(
        Payment.objects.filter(status='COMPLETED').only(
            'id', 'booking_id', 'amount', 'method', 'transactionId', 'metadata', 'createdAt'
        )
    )
    all_paid_invoices = list(
        Invoice.objects.filter(status='PAID').only(
            'id', 'booking_id', 'totalAmount', 'updatedAt'
        )
    )

    years_seen = {now_bd.year, now_bd.year - 1, now_bd.year - 2, chart_year}
    for b in all_bookings:
        if b.createdAt:
            years_seen.add(b.createdAt.astimezone(bd_tz).year)
    for p in all_paid_payments:
        if p.createdAt:
            years_seen.add(p.createdAt.astimezone(bd_tz).year)
    for inv in all_paid_invoices:
        if inv.updatedAt:
            years_seen.add(inv.updatedAt.astimezone(bd_tz).year)
    available_years = sorted(years_seen)

    def matches_filter(dt):
        if not dt:
            return selected_year is None and selected_month is None
        dt_bd = dt.astimezone(bd_tz)
        if selected_year is not None and dt_bd.year != selected_year:
            return False
        if selected_month is not None and dt_bd.month != selected_month:
            return False
        return True

    filtered_bookings = [b for b in all_bookings if matches_filter(b.createdAt)]
    filtered_payments = [p for p in all_paid_payments if matches_filter(p.createdAt)]
    filtered_invoices = [inv for inv in all_paid_invoices if matches_filter(inv.updatedAt)]

    total_bookings = len(filtered_bookings)
    completed_bookings = sum(1 for b in filtered_bookings if b.status == 'COMPLETED')

    paid_payment_booking_ids = {p.booking_id for p in filtered_payments if p.booking_id}
    paid_payments_sum = sum(float(p.amount or 0.0) for p in filtered_payments)
    from django.conf import settings as _settings
    from invoices.models import CommissionLedger, CommissionStatus
    comm_rate = float(getattr(_settings, 'PLATFORM_COMMISSION_RATE', 0.10))

    # 1. Revenue = exact sum of PAID invoices in scope
    total_revenue = round(sum(float(inv.totalAmount or 0.0) for inv in filtered_invoices), 2)

    # 2. Commission = exact sum of active CommissionLedger commissionAmount in scope
    active_ledger_all = list(
        CommissionLedger.objects.exclude(status=CommissionStatus.REVERSED).only(
            'id', 'booking_id', 'invoice_id', 'commissionAmount', 'paymentMethod', 'status', 'createdAt'
        )
    )
    active_ledger_booking_ids = {row.booking_id for row in active_ledger_all if row.booking_id}
    filtered_inv_booking_ids = {inv.booking_id for inv in filtered_invoices if inv.booking_id}
    if view_mode == 'all' and selected_year is None and selected_month is None:
        scoped_ledger = active_ledger_all
    else:
        scoped_ledger = [
            row for row in active_ledger_all
            if (row.booking_id in filtered_inv_booking_ids) or matches_filter(row.createdAt)
        ]

    if active_ledger_all:
        platform_earnings = round(sum(float(row.commissionAmount or 0.0) for row in scoped_ledger), 2)
    else:
        platform_earnings = round(float(round(total_revenue * comm_rate)), 2)

    # 3. Completed bookings aligned with active CommissionLedger records
    if active_ledger_all:
        completed_bookings = sum(1 for b in filtered_bookings if b.id in active_ledger_booking_ids)
    else:
        completed_bookings = sum(1 for b in filtered_bookings if b.status == 'COMPLETED')

    paid_count = len(filtered_invoices)
    average_order_value = round(total_revenue / paid_count, 2) if paid_count > 0 else 0.0
    completion_rate = round((completed_bookings / total_bookings) * 100, 1) if total_bookings > 0 else 0.0

    # Status breakdown for the active filter scope
    status_breakdown = {
        'PENDING': 0,
        'ACCEPTED': 0,
        'ON_THE_WAY': 0,
        'IN_PROGRESS': 0,
        'COMPLETED': 0,
        'CANCELLED': 0,
        'DISPUTED': 0,
    }
    category_counts = defaultdict(lambda: {'bookings': 0, 'completed': 0})
    for b in filtered_bookings:
        is_ledger_completed = b.id in active_ledger_booking_ids if active_ledger_all else (b.status == 'COMPLETED')
        if b.status == 'COMPLETED' and active_ledger_all and not is_ledger_completed:
            pass
        elif b.status in status_breakdown:
            status_breakdown[b.status] += 1
        cat_name = (
            (b.category.name if b.category else None)
            or (b.service.category.name if b.service and b.service.category else None)
            or 'General Electrical'
        )
        category_counts[cat_name]['bookings'] += 1
        if is_ledger_completed:
            category_counts[cat_name]['completed'] += 1

    # 4. Payment Channels derived from the exact PAID invoices so sum(paymentMethods) == totalRevenue
    payment_by_booking = {}
    for p in all_paid_payments:
        if p.booking_id and p.booking_id not in payment_by_booking:
            payment_by_booking[p.booking_id] = p
    ledger_by_booking = {row.booking_id: row for row in active_ledger_all if row.booking_id}

    method_totals = defaultdict(lambda: {'count': 0, 'amount': 0.0})
    for inv in filtered_invoices:
        p = payment_by_booking.get(inv.booking_id)
        lrow = ledger_by_booking.get(inv.booking_id)
        raw_method = (p.method if p else None) or (lrow.paymentMethod if lrow else None) or 'CASH'
        m = str(raw_method).upper().strip() or 'CASH'
        amt = float(inv.totalAmount or 0.0)
        method_totals[m]['count'] += 1
        method_totals[m]['amount'] = round(method_totals[m]['amount'] + amt, 2)

    payment_methods = sorted(
        [
            {'method': method, 'count': stats['count'], 'amount': stats['amount']}
            for method, stats in method_totals.items()
        ],
        key=lambda item: (-item['amount'], -item['count']),
    )
    sandbox_methods = []

    top_categories = sorted(
        [
            {'name': name, 'bookings': stats['bookings'], 'completed': stats['completed']}
            for name, stats in category_counts.items()
        ],
        key=lambda item: (-item['bookings'], item['name']),
    )[:6]

    # 1. 30-day Asia/Dhaka daily series
    days_count = 30
    start_date_bd = today_bd - timedelta(days=days_count - 1)
    daily_buckets = {}
    for offset in range(days_count):
        d = start_date_bd + timedelta(days=offset)
        key = d.isoformat()
        daily_buckets[key] = {
            'date': key,
            'label': d.strftime('%d %b'),
            'bookings': 0,
            'completed': 0,
            'revenue': 0.0,
            'commission': 0.0,
        }

    # 2. Month-wise series (1..12 for chart_year)
    month_names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    monthly_buckets = {
        m: {
            'month': m,
            'year': chart_year,
            'key': f'{chart_year}-{m:02d}',
            'label': month_names[m - 1],
            'bookings': 0,
            'completed': 0,
            'revenue': 0.0,
            'commission': 0.0,
        }
        for m in range(1, 13)
    }

    # 3. Year-wise series (across available_years)
    yearly_buckets = {
        yr: {
            'year': yr,
            'label': str(yr),
            'bookings': 0,
            'completed': 0,
            'revenue': 0.0,
            'commission': 0.0,
        }
        for yr in available_years
    }

    for b in all_bookings:
        if not b.createdAt:
            continue
        dt_bd = b.createdAt.astimezone(bd_tz)
        d_key = dt_bd.date().isoformat()
        is_ledger_done = b.id in active_ledger_booking_ids if active_ledger_all else (b.status == 'COMPLETED')
        if d_key in daily_buckets:
            daily_buckets[d_key]['bookings'] += 1
            if is_ledger_done:
                daily_buckets[d_key]['completed'] += 1
        if dt_bd.year == chart_year:
            monthly_buckets[dt_bd.month]['bookings'] += 1
            if is_ledger_done:
                monthly_buckets[dt_bd.month]['completed'] += 1
        if dt_bd.year in yearly_buckets:
            yearly_buckets[dt_bd.year]['bookings'] += 1
            if is_ledger_done:
                yearly_buckets[dt_bd.year]['completed'] += 1

    def add_revenue_to_series(dt, amt):
        if not dt:
            return
        dt_bd = dt.astimezone(bd_tz)
        d_key = dt_bd.date().isoformat()
        if d_key in daily_buckets:
            daily_buckets[d_key]['revenue'] = round(daily_buckets[d_key]['revenue'] + amt, 2)
        if dt_bd.year == chart_year:
            monthly_buckets[dt_bd.month]['revenue'] = round(monthly_buckets[dt_bd.month]['revenue'] + amt, 2)
        if dt_bd.year in yearly_buckets:
            yearly_buckets[dt_bd.year]['revenue'] = round(yearly_buckets[dt_bd.year]['revenue'] + amt, 2)

    def add_commission_to_series(dt, comm_amt):
        if not dt:
            return
        dt_bd = dt.astimezone(bd_tz)
        d_key = dt_bd.date().isoformat()
        if d_key in daily_buckets:
            daily_buckets[d_key]['commission'] = round(daily_buckets[d_key]['commission'] + comm_amt, 2)
        if dt_bd.year == chart_year:
            monthly_buckets[dt_bd.month]['commission'] = round(monthly_buckets[dt_bd.month]['commission'] + comm_amt, 2)
        if dt_bd.year in yearly_buckets:
            yearly_buckets[dt_bd.year]['commission'] = round(yearly_buckets[dt_bd.year]['commission'] + comm_amt, 2)

    for inv in all_paid_invoices:
        add_revenue_to_series(inv.updatedAt, float(inv.totalAmount or 0.0))

    for row in active_ledger_all:
        add_commission_to_series(row.createdAt, float(row.commissionAmount or 0.0))

    daily_series = [daily_buckets[(start_date_bd + timedelta(days=i)).isoformat()] for i in range(days_count)]
    monthly_series = [monthly_buckets[m] for m in range(1, 13)]
    yearly_series = [yearly_buckets[yr] for yr in available_years]

    return api_success(data={
        'totalUsers': total_users,
        'totalCustomers': total_customers,
        'totalServiceProviders': total_service_providers,
        'totalElectricians': total_service_providers,
        'pendingVerifications': pending_verifications,
        'openDisputes': open_disputes,
        'totalBookings': total_bookings,
        'completedBookings': completed_bookings,
        'completionRate': completion_rate,
        'averageOrderValue': average_order_value,
        'totalRevenue': total_revenue,
        'platformEarnings': platform_earnings,
        'gmv': total_revenue,
        'platformRevenue': platform_earnings,
        'statusBreakdown': status_breakdown,
        'paymentMethods': payment_methods,
        'sandboxMethods': sandbox_methods,
        'topCategories': top_categories,
        'dailySeries': daily_series,
        'monthlySeries': monthly_series,
        'yearlySeries': yearly_series,
        'availableYears': available_years,
        'activeFilter': {
            'view': view_mode,
            'year': selected_year,
            'month': selected_month,
            'chartYear': chart_year,
        },
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_users_list(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    from django.db.models import Q
    role = request.query_params.get('role')
    qs = User.objects.select_related('electricianProfile').filter(
        ~Q(role__in=[User.Role.SERVICE_PROVIDER, 'ELECTRICIAN']) | Q(electricianProfile__verificationStatus='APPROVED')
    )
    if role:
        qs = qs.filter(role=_normalize_role(role))
    return api_success(data=UserSerializer(qs, many=True).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def admin_toggle_user_status(request, id):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    user = User.objects.filter(id=id).first()
    if not user:
        return api_error('User not found', code='NOT_FOUND', status_code=404)

    user.isActive = not user.isActive
    user.save()
    return api_success(data=UserSerializer(user).data, message=f"User {'activated' if user.isActive else 'deactivated'} successfully.")

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_audit_logs(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    logs = AuditLog.objects.all()[:100]
    return api_success(data=AuditLogSerializer(logs, many=True).data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_update_avatar(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    if 'avatar' in request.FILES:
        file = request.FILES['avatar']
        try:
            _, _, public_url = validate_and_save_upload(file, subdir='avatars', allow_pdf=False)
            request.user.avatarUrl = public_url
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)
    elif request.data.get('avatarUrl'):
        avatar_url = str(request.data.get('avatarUrl')).strip()
        if not _is_own_uploaded_avatar(request.user, avatar_url):
            return api_error(
                'External avatar URLs are not allowed. Please upload a JPG, PNG, or WebP image file.',
                code='INVALID_AVATAR_URL',
                status_code=400,
            )
        request.user.avatarUrl = avatar_url
    else:
        return api_error('Please provide an avatar image file.', code='VALIDATION_ERROR', status_code=400)

    request.user.save(update_fields=['avatarUrl'])
    return api_success(data=UserSerializer(request.user).data, message='Avatar updated successfully.')

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def admin_categories_view(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    from electricians.models import Category
    from electricians.serializers import CategorySerializer
    from django.utils.text import slugify

    if request.method == 'POST':
        name = str(request.data.get('name') or '').strip()
        description = str(request.data.get('description') or '').strip()
        if not name:
            return api_error('Category name is required.', code='VALIDATION_ERROR', status_code=400)
        slug = slugify(name)
        if Category.objects.filter(slug=slug).exists():
            return api_error('Category already exists.', code='DUPLICATE', status_code=409)
        cat = Category.objects.create(name=name, slug=slug, description=description, isActive=True)
        return api_success(data=CategorySerializer(cat).data, message='Category created.', status_code=201)

    cats = Category.objects.all().order_by('name')
    return api_success(data=CategorySerializer(cats, many=True).data)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def admin_category_detail_view(request, id):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    from electricians.models import Category
    from electricians.serializers import CategorySerializer
    cat = Category.objects.filter(id=id).first()
    if not cat:
        return api_error('Category not found.', code='NOT_FOUND', status_code=404)

    if 'isActive' in request.data:
        cat.isActive = bool(request.data['isActive'])
    if 'name' in request.data and str(request.data['name']).strip():
        cat.name = str(request.data['name']).strip()
    if 'description' in request.data:
        cat.description = str(request.data['description']).strip()
    cat.save()
    return api_success(data=CategorySerializer(cat).data, message='Category updated.')


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_bookings_list(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from bookings.models import Booking
    from bookings.serializers import BookingSerializer
    from electricians.models import ElectricianProfile
    from django.db.models import Q

    qs = Booking.objects.select_related('customer', 'electrician__user', 'service', 'category').prefetch_related('quotes__electrician__user', 'statusHistory').order_by('-createdAt')
    status_filter = str(request.query_params.get('status') or '').strip().upper()
    if status_filter and status_filter != 'ALL':
        qs = qs.filter(status=status_filter)
    area_filter = str(request.query_params.get('area') or '').strip()
    if area_filter:
        qs = qs.filter(Q(addressCity__icontains=area_filter) | Q(addressStreet__icontains=area_filter))
    date_filter = str(request.query_params.get('date') or '').strip()
    if date_filter:
        qs = qs.filter(scheduledAt__date=date_filter)
    search_q = str(request.query_params.get('search') or '').strip()
    if search_q:
        qs = qs.filter(
            Q(bookingNumber__icontains=search_q)
            | Q(customer__name__icontains=search_q)
            | Q(electrician__user__name__icontains=search_q)
            | Q(problemDescription__icontains=search_q)
            | Q(addressCity__icontains=search_q)
        )

    bookings = list(qs[:100])
    providers = list(
        ElectricianProfile.objects.filter(verificationStatus='APPROVED', isSuspended=False)
        .select_related('user')
        .order_by('user__name')
    )
    available_providers = [
        {
            'id': str(p.id),
            'name': p.user.name,
            'city': p.city,
            'hourlyRate': p.hourlyRate,
            'isOnline': p.isOnline,
        }
        for p in providers
    ]
    return api_success(data={
        'bookings': BookingSerializer(bookings, many=True, context={'request': request}).data,
        'availableProviders': available_providers,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_reassign_booking(request, id):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from django.db import transaction
    from bookings.models import Booking, BookingStatus, BookingStatusHistory
    from bookings.serializers import BookingSerializer
    from electricians.models import ElectricianProfile

    provider_id = request.data.get('electricianId') or request.data.get('serviceProviderId')
    if not provider_id:
        return api_error('Select a service provider to reassign this job.', code='VALIDATION_ERROR', status_code=400)

    with transaction.atomic():
        booking = Booking.objects.select_for_update().select_related('customer', 'electrician__user').filter(id=id).first()
        if not booking:
            return api_error('Booking not found', code='NOT_FOUND', status_code=404)
        if booking.status in (BookingStatus.COMPLETED, BookingStatus.CANCELLED):
            return api_error('Cannot reassign a completed or cancelled booking.', code='BOOKING_LOCKED', status_code=400)

        new_pro = ElectricianProfile.objects.select_related('user').filter(id=provider_id, verificationStatus='APPROVED').first()
        if not new_pro:
            return api_error('Selected service provider not found or not approved.', code='NOT_FOUND', status_code=404)

        old_pro_name = booking.electrician.user.name if booking.electrician and booking.electrician.user else 'Unassigned'
        booking.electrician = new_pro
        booking.electricianPhone = new_pro.user.phone
        if booking.status == BookingStatus.PENDING:
            booking.status = BookingStatus.ACCEPTED
        if not booking.startOtp:
            import random
            booking.startOtp = f'{random.randint(1000, 9999)}'
        booking.save()

        BookingStatusHistory.objects.create(
            booking=booking,
            fromStatus=booking.status,
            toStatus=booking.status,
            changedBy=request.user,
            reason=f'Admin reassigned from {old_pro_name} to {new_pro.user.name}',
        )
        try:
            Notification.objects.create(
                user=new_pro.user,
                title=f'Admin Assigned Job #{booking.bookingNumber}',
                message=f'Admin assigned booking #{booking.bookingNumber} in {booking.addressCity} to you.',
                type='BOOKING_STATUS',
                entityType='BOOKING',
                entityId=str(booking.id),
            )
            Notification.objects.create(
                user=booking.customer,
                title=f'Specialist Updated for #{booking.bookingNumber}',
                message=f'Admin assigned {new_pro.user.name} to your booking #{booking.bookingNumber}.',
                type='BOOKING_STATUS',
                entityType='BOOKING',
                entityId=str(booking.id),
            )
            AuditLog.objects.create(
                user=request.user,
                action='ADMIN_BOOKING_REASSIGNED',
                entityType='Booking',
                entityId=str(booking.id),
                details={'bookingNumber': booking.bookingNumber, 'from': old_pro_name, 'to': new_pro.user.name},
            )
        except Exception:
            pass

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message=f'Reassigned to {new_pro.user.name}.')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_cancel_booking(request, id):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from django.db import transaction
    from bookings.models import Booking, BookingStatus, BookingStatusHistory
    from bookings.serializers import BookingSerializer
    from invoices.views import reverse_booking_commission

    reason = str(request.data.get('reason') or 'Cancelled by Administrator').strip()
    with transaction.atomic():
        booking = Booking.objects.select_for_update().select_related('customer', 'electrician__user').filter(id=id).first()
        if not booking:
            return api_error('Booking not found', code='NOT_FOUND', status_code=404)
        if booking.status == BookingStatus.COMPLETED:
            return api_error('Completed bookings cannot be cancelled.', code='BOOKING_LOCKED', status_code=400)
        if booking.status == BookingStatus.CANCELLED:
            return api_error('Booking is already cancelled.', code='ALREADY_CANCELLED', status_code=400)

        from_status = booking.status
        booking.status = BookingStatus.CANCELLED
        booking.cancellationReason = reason
        booking.cancelledBy = request.user
        booking.save()

        BookingStatusHistory.objects.create(
            booking=booking,
            fromStatus=from_status,
            toStatus=BookingStatus.CANCELLED,
            changedBy=request.user,
            reason=reason,
        )
        reverse_booking_commission(booking)
        Notification.objects.filter(
            type__in=['SCHEDULE_REMINDER_PRE', 'SCHEDULE_REMINDER_DUE'],
            entityType='BOOKING',
            entityId=str(booking.id),
        ).delete()
        try:
            for target_user in [booking.customer, booking.electrician.user if booking.electrician else None]:
                if target_user:
                    Notification.objects.create(
                        user=target_user,
                        title=f'Booking #{booking.bookingNumber} Cancelled by Admin',
                        message=f'Admin cancelled booking #{booking.bookingNumber}. Reason: {reason}',
                        type='BOOKING_STATUS',
                        entityType='BOOKING',
                        entityId=str(booking.id),
                    )
            AuditLog.objects.create(
                user=request.user,
                action='ADMIN_BOOKING_CANCELLED',
                entityType='Booking',
                entityId=str(booking.id),
                details={'bookingNumber': booking.bookingNumber, 'reason': reason},
            )
        except Exception:
            pass

    return api_success(data=BookingSerializer(booking, context={'request': request}).data, message='Booking cancelled by admin.')
