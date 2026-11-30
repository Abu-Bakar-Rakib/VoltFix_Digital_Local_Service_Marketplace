from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from django.contrib.auth import authenticate
from voltfix.response import api_success, api_error
from .models import User, Notification, AuditLog
from .serializers import UserSerializer, NotificationSerializer, AuditLogSerializer
from .authentication import generate_tokens

@api_view(['POST'])
@permission_classes([AllowAny])
def register_view(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    name = data.get('name', '').strip()
    password = data.get('password', '')
    role = data.get('role', User.Role.CUSTOMER).upper()
    phone = data.get('phone', '')

    if not email or not password or not name:
        return api_error('Name, email, and password are required', code='VALIDATION_ERROR', status_code=400)

    if User.objects.filter(email=email).exists():
        return api_error('User with this email already exists', code='EMAIL_EXISTS', status_code=409)

    target_role = role if role in User.Role.values else User.Role.CUSTOMER
    user = User.objects.create_user(
        email=email,
        password=password,
        name=name,
        phone=phone,
        role=target_role,
        isVerified=(target_role != User.Role.ELECTRICIAN)
    )

    # Auto-create ElectricianProfile when registering as an electrician
    if user.role == User.Role.ELECTRICIAN:
        from electricians.models import ElectricianProfile, VerificationDocument, DocumentType
        import json

        nid_number = str(data.get('nidNumber') or data.get('nid') or '').strip()
        avatar_file = request.FILES.get('avatar')
        if not nid_number:
            user.delete()
            return api_error('NID number is required for service providers.', code='VALIDATION_ERROR', status_code=400)
        if not avatar_file:
            user.delete()
            return api_error('A profile picture is required for service providers.', code='VALIDATION_ERROR', status_code=400)

        from django.core.files.storage import default_storage
        file_path = default_storage.save(f"avatars/{user.id}_{avatar_file.name}", avatar_file)
        user.avatarUrl = f"/uploads/{file_path}"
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

        profile = ElectricianProfile.objects.create(
            user=user,
            experienceYears=int(data.get('experienceYears', 0)),
            city=data.get('city', 'Dhaka'),
            hourlyRate=float(data.get('hourlyRate', 30.0)),
            skills=skills_list,
            verificationStatus='PENDING',
        )
        VerificationDocument.objects.create(
            electricianProfile=profile,
            documentType=DocumentType.GOVERNMENT_ID,
            documentNumber=nid_number,
            documentUrl=user.avatarUrl or '',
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

    if user.role == User.Role.ELECTRICIAN:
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
            'verificationToken': 'sample-dev-token'
        },
        message='Registration successful.',
        status_code=201
    )
    res.set_cookie('refreshToken', refresh_token, httponly=True, samesite='Lax', max_age=7*24*3600)
    return res

@api_view(['POST'])
@permission_classes([AllowAny])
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
        return api_error('Account is deactivated. Please contact support.', code='ACCOUNT_DEACTIVATED', status_code=403)

    if user.role == User.Role.ELECTRICIAN:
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
    res.set_cookie('refreshToken', refresh_token, httponly=True, samesite='Lax', max_age=7*24*3600)
    return res

@api_view(['POST', 'GET'])
@permission_classes([AllowAny])
def logout_view(request):
    res = api_success(data=None, message='Logged out successfully.')
    res.delete_cookie('refreshToken', path='/', samesite='Lax')
    res.delete_cookie('refreshToken', path='/')
    res.delete_cookie('refreshToken')
    return res

@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password_view(request):
    from django.core.signing import TimestampSigner
    from django.conf import settings
    email = str(request.data.get('email') or '').strip().lower()
    if not email:
        return api_error('Email is required.', code='VALIDATION_ERROR', status_code=400)

    user = User.objects.filter(email=email).first()
    reset_token = None
    if user:
        signer = TimestampSigner()
        reset_token = signer.sign(str(user.id))

    payload = {'resetToken': reset_token} if settings.DEBUG and reset_token else None
    return api_success(
        data=payload,
        message='If an account exists with that email, a password reset link has been generated.'
    )

@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password_view(request):
    from django.core.signing import TimestampSigner, BadSignature, SignatureExpired
    token = str(request.data.get('token') or '').strip()
    new_password = str(request.data.get('newPassword') or '')
    if not token or len(new_password) < 6:
        return api_error('Valid token and password (min 6 characters) are required.', code='VALIDATION_ERROR', status_code=400)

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

    user.set_password(new_password)
    user.save(update_fields=['password'])
    return api_success(message='Password has been reset successfully. You can now sign in.')

@api_view(['POST'])
@permission_classes([AllowAny])
def refresh_token_view(request):
    import jwt
    from django.conf import settings

    token = request.COOKIES.get('refreshToken') or request.data.get('refreshToken')
    if not token:
        return api_error('Refresh token required', code='MISSING_REFRESH_TOKEN', status_code=401)

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
        user_id = payload.get('userId')
        user = User.objects.filter(id=user_id, isActive=True).first()
        if not user:
            return api_error('User not found or inactive', code='USER_NOT_FOUND', status_code=401)

        access_token, refresh_token = generate_tokens(user)
        res = api_success(data={'accessToken': access_token}, message='Token refreshed successfully.')
        res.set_cookie('refreshToken', refresh_token, httponly=True, samesite='Lax', max_age=7*24*3600)
        return res
    except Exception as e:
        return api_error('Invalid or expired refresh token', code='INVALID_REFRESH_TOKEN', status_code=401)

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
        file_path = default_storage.save(f"avatars/{request.user.id}_{file.name}", file)
        request.user.avatarUrl = f"/uploads/{file_path}"
    elif request.data.get('avatarUrl'):
        avatar_url = str(request.data.get('avatarUrl')).strip()
        if not (avatar_url.startswith('http://') or avatar_url.startswith('https://') or avatar_url.startswith('/')):
            return api_error('Invalid avatar URL.', code='VALIDATION_ERROR', status_code=400)
        request.user.avatarUrl = avatar_url
    else:
        return api_error('Please provide an image file or URL.', code='VALIDATION_ERROR', status_code=400)

    request.user.save(update_fields=['avatarUrl'])
    return api_success(data=UserSerializer(request.user).data, message='Profile picture updated successfully.')

# Notifications
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def notifications_list(request):
    notifications = Notification.objects.filter(user=request.user)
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

    from django.db.models import Sum, Q
    verified_users_qs = User.objects.filter(
        ~Q(role=User.Role.ELECTRICIAN) | Q(electricianProfile__verificationStatus='APPROVED')
    )
    total_users = verified_users_qs.count()
    total_customers = verified_users_qs.filter(role=User.Role.CUSTOMER).count()
    total_electricians = verified_users_qs.filter(role=User.Role.ELECTRICIAN).count()

    from electricians.models import ElectricianProfile
    from bookings.models import Booking
    from invoices.models import Invoice, Payment

    pending_verifications = ElectricianProfile.objects.filter(verificationStatus='PENDING').count()
    total_bookings = Booking.objects.count()
    completed_bookings = Booking.objects.filter(status='COMPLETED').count()
    paid_invoices_sum = Invoice.objects.filter(status='PAID').aggregate(sum=Sum('totalAmount'))['sum'] or 0.0
    paid_payments_sum = Payment.objects.filter(status='COMPLETED').aggregate(sum=Sum('amount'))['sum'] or 0.0
    total_revenue = max(paid_invoices_sum, paid_payments_sum)
    platform_earnings = round(total_revenue * 0.10, 2)

    return api_success(data={
        'totalUsers': total_users,
        'totalCustomers': total_customers,
        'totalElectricians': total_electricians,
        'pendingVerifications': pending_verifications,
        'totalBookings': total_bookings,
        'completedBookings': completed_bookings,
        'totalRevenue': total_revenue,
        'platformEarnings': platform_earnings,
        'gmv': total_revenue,
        'platformRevenue': platform_earnings,
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_users_list(request):
    if request.user.role != User.Role.ADMIN:
        return api_error('Forbidden', code='FORBIDDEN', status_code=403)

    from django.db.models import Q
    role = request.query_params.get('role')
    qs = User.objects.filter(
        ~Q(role=User.Role.ELECTRICIAN) | Q(electricianProfile__verificationStatus='APPROVED')
    )
    if role:
        qs = qs.filter(role=role.upper())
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
        from django.core.files.storage import default_storage
        file = request.FILES['avatar']
        file_path = default_storage.save(f"avatars/{request.user.id}_{file.name}", file)
        request.user.avatarUrl = f"/uploads/{file_path}"
    elif request.data.get('avatarUrl'):
        avatar_url = str(request.data.get('avatarUrl')).strip()
        if not (avatar_url.startswith('http://') or avatar_url.startswith('https://') or avatar_url.startswith('/')):
            return api_error('Invalid avatar URL.', code='VALIDATION_ERROR', status_code=400)
        request.user.avatarUrl = avatar_url
    else:
        return api_error('Please provide an avatar file or URL.', code='VALIDATION_ERROR', status_code=400)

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
