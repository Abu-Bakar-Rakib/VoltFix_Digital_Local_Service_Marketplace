import math
import re
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from voltfix.uploads import UploadValidationError, validate_and_save_upload
from .models import Category, ElectricianProfile, Service, AvailabilitySlot, TimeOff, VerificationDocument, VerificationStatus, Favorite
from .serializers import (
    CategorySerializer,
    ElectricianProfileSerializer,
    PublicElectricianProfileSerializer,
    ServiceSerializer,
    AvailabilitySlotSerializer,
    TimeOffSerializer,
    VerificationDocumentSerializer
)
from .geo import calculate_distance_km, calculate_bounding_box

@api_view(['GET'])
@permission_classes([AllowAny])
def get_categories(request):
    cats = Category.objects.filter(isActive=True)
    return api_success(data=CategorySerializer(cats, many=True).data)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_profile_by_id(request, id):
    profile = ElectricianProfile.objects.filter(id=id).select_related('user').prefetch_related(
        'services__category', 'availabilitySlots', 'documents', 'timeOffs'
    ).first()
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    viewer = getattr(request, 'user', None)
    is_owner = bool(viewer and viewer.is_authenticated and profile.user_id == viewer.id)
    is_admin = bool(viewer and viewer.is_authenticated and getattr(viewer, 'role', '') == 'ADMIN')
    serializer_cls = ElectricianProfileSerializer if (is_owner or is_admin) else PublicElectricianProfileSerializer
    data = serializer_cls(profile).data

    # Attach reviews if reviews app exists
    from reviews.models import Review
    from reviews.serializers import ReviewSerializer
    reviews = Review.objects.filter(electrician=profile).select_related('customer').order_by('-createdAt')[:10]
    data['reviews'] = ReviewSerializer(reviews, many=True).data

    from bookings.scheduling import get_provider_booked_slots
    data['bookedSlots'] = get_provider_booked_slots(profile)

    return api_success(data=data)


@api_view(['GET'])
@permission_classes([AllowAny])
def get_provider_booked_slots_view(request, id):
    profile = ElectricianProfile.objects.filter(id=id).first()
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)
    from bookings.scheduling import get_provider_booked_slots
    return api_success(data=get_provider_booked_slots(profile))

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def my_profile_view(request):
    from invoices.views import sync_provider_due_and_suspension
    from bookings.scheduling import dispatch_scheduled_job_reminders
    profile, _ = ElectricianProfile.objects.get_or_create(user=request.user)
    sync_provider_due_and_suspension(profile, actor=request.user)
    dispatch_scheduled_job_reminders(user=request.user)
    profile.refresh_from_db()
    if request.method == 'GET':
        return api_success(data=ElectricianProfileSerializer(profile).data)

    data = request.data
    updatable = [
        'bio', 'experienceYears', 'skills', 'serviceRadiusKm', 'latitude',
        'longitude', 'addressText', 'city', 'hourlyRate', 'emergencyAvailable',
        'portfolioPhotos'
    ]
    for key in updatable:
        if key in data:
            setattr(profile, key, data[key])
    profile.save()
    return api_success(data=ElectricianProfileSerializer(profile).data, message='Profile updated.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def toggle_online_view(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)
    profile.isOnline = not profile.isOnline
    profile.save()
    return api_success(data={'isOnline': profile.isOnline}, message=f"You are now {'online' if profile.isOnline else 'offline'}.")

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_service_view(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    data = request.data
    category_id = data.get('categoryId')
    category = Category.objects.filter(id=category_id).first()
    if not category:
        return api_error('Category not found', code='NOT_FOUND', status_code=404)

    service = Service.objects.create(
        electricianProfile=profile,
        category=category,
        title=data.get('title', 'Service'),
        description=data.get('description', ''),
        pricingType=data.get('pricingType', 'FIXED'),
        basePrice=float(data.get('basePrice', 0.0)),
        estimatedDurationMin=int(data.get('estimatedDurationMin', 60))
    )
    return api_success(data=ServiceSerializer(service).data, message='Service created.', status_code=201)

@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def service_detail_view(request, id):
    profile = getattr(request.user, 'electricianProfile', None)
    service = Service.objects.filter(id=id, electricianProfile=profile).first()
    if not service:
        return api_error('Service not found', code='NOT_FOUND', status_code=404)

    if request.method == 'DELETE':
        service.delete()
        return api_success(message='Service deleted.')

    data = request.data
    for field in ['title', 'description', 'pricingType', 'basePrice', 'estimatedDurationMin', 'isActive']:
        if field in data:
            setattr(service, field, data[field])
    service.save()
    return api_success(data=ServiceSerializer(service).data, message='Service updated.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def set_availability_view(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    slots_data = request.data.get('slots', [])
    AvailabilitySlot.objects.filter(electricianProfile=profile).delete()
    created_slots = []
    for s in slots_data:
        slot = AvailabilitySlot.objects.create(
            electricianProfile=profile,
            dayOfWeek=int(s.get('dayOfWeek', 0)),
            startTime=s.get('startTime', '09:00'),
            endTime=s.get('endTime', '18:00'),
            isActive=s.get('isActive', True)
        )
        created_slots.append(slot)

    return api_success(data=AvailabilitySlotSerializer(created_slots, many=True).data, message='Availability slots updated.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_time_off_view(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    data = request.data
    record = TimeOff.objects.create(
        electricianProfile=profile,
        startDate=data.get('startDate'),
        endDate=data.get('endDate'),
        reason=data.get('reason', '')
    )
    return api_success(data=TimeOffSerializer(record).data, message='Time off registered.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def upload_document_view(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='NOT_FOUND', status_code=404)

    data = request.data
    doc_url = ''
    doc_file = request.FILES.get('document') or request.FILES.get('file')
    if doc_file:
        try:
            _, _, doc_url = validate_and_save_upload(doc_file, subdir='documents', allow_pdf=True)
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)
    elif data.get('documentUrl'):
        raw_url = str(data.get('documentUrl')).strip()
        if raw_url.startswith('/uploads/'):
            doc_url = raw_url
        else:
            return api_error('Invalid document URL. Please upload a JPG, PNG, WebP, or PDF file.', code='INVALID_FILE', status_code=400)

    doc = VerificationDocument.objects.create(
        electricianProfile=profile,
        documentType=data.get('documentType', 'TRADE_LICENSE'),
        documentUrl=doc_url,
        documentNumber=data.get('documentNumber', ''),
        verificationStatus=VerificationStatus.PENDING
    )
    return api_success(data=VerificationDocumentSerializer(doc).data, message='Document submitted for review.', status_code=201)

def _parse_float(value, default=None):
    if value in (None, ''):
        return default
    try:
        parsed = float(value)
        return parsed if math.isfinite(parsed) else default
    except (ValueError, TypeError):
        return default


def _parse_int(value, default=1):
    if value in (None, ''):
        return default
    try:
        return int(value)
    except (ValueError, TypeError):
        return default


# Geospatial Search View
@api_view(['GET'])
@permission_classes([AllowAny])
def search_view(request):
    params = request.query_params
    lat = _parse_float(params.get('lat'), 23.8103)
    lng = _parse_float(params.get('lng'), 90.4125)
    radius_km = max(0.0, _parse_float(params.get('radius'), 25.0))

    category_id = params.get('categoryId')
    min_rating = _parse_float(params.get('minRating'))
    min_price = _parse_float(params.get('minPrice'))
    max_price = _parse_float(params.get('maxPrice'))
    emergency_only = params.get('emergencyOnly') in ('true', '1', True)
    available_now = params.get('availableNow') in ('true', '1', True)
    query = params.get('query', '').strip().lower()
    sort = params.get('sort', 'distance_asc')
    page = max(1, _parse_int(params.get('page'), 1))
    limit = max(1, min(50, _parse_int(params.get('limit'), 12)))

    # Enforce any expired 24-hour commission due grace deadlines before listing providers
    from invoices.views import enforce_expired_due_grace_periods
    enforce_expired_due_grace_periods()

    # Bounding box prefilter
    bbox = calculate_bounding_box(lat, lng, radius_km)
    qs = ElectricianProfile.objects.filter(
        verificationStatus=VerificationStatus.APPROVED,
        isSuspended=False,
        latitude__gte=bbox['min_lat'],
        latitude__lte=bbox['max_lat'],
        longitude__gte=bbox['min_lon'],
        longitude__lte=bbox['max_lon']
    ).select_related('user').prefetch_related('services__category')

    if available_now:
        qs = qs.filter(isOnline=True)
    if emergency_only:
        qs = qs.filter(emergencyAvailable=True)
    if min_rating:
        qs = qs.filter(ratingAverage__gte=min_rating)
    if min_price:
        qs = qs.filter(hourlyRate__gte=min_price)
    if max_price:
        qs = qs.filter(hourlyRate__lte=max_price)
    if category_id:
        import uuid as _uuid
        try:
            _uuid.UUID(str(category_id))
            qs = qs.filter(services__category_id=category_id).distinct()
        except ValueError:
            qs = qs.filter(services__category__slug=category_id).distinct()

    items = []
    for profile in qs:
        dist = calculate_distance_km(lat, lng, profile.latitude, profile.longitude)
        if dist <= radius_km:
            if query:
                def _matches(text: str) -> bool:
                    if len(query) <= 3:
                        return bool(re.search(rf'\b{re.escape(query)}s?\b', text))
                    return query in text

                user_name = profile.user.name.lower()
                bio = (profile.bio or '').lower()
                city = (profile.city or '').lower()
                skills = [s.lower() for s in (profile.skills or [])]
                service_titles = [s.title.lower() for s in profile.services.all()]
                category_names = [s.category.name.lower() for s in profile.services.all()]
                if not (
                    _matches(user_name) or _matches(bio) or _matches(city) or
                    any(_matches(sk) for sk in skills) or
                    any(_matches(st) for st in service_titles) or
                    any(_matches(cn) for cn in category_names)
                ):
                    continue
            profile.distanceKm = dist
            items.append(profile)

    # Sorting
    if sort == 'distance_asc':
        items.sort(key=lambda x: getattr(x, 'distanceKm', 999999))
    elif sort == 'rating_desc':
        items.sort(key=lambda x: x.ratingAverage, reverse=True)
    elif sort == 'price_asc':
        items.sort(key=lambda x: x.hourlyRate)
    elif sort == 'price_desc':
        items.sort(key=lambda x: x.hourlyRate, reverse=True)
    elif sort == 'experience_desc':
        items.sort(key=lambda x: x.experienceYears, reverse=True)

    total = len(items)
    start = (page - 1) * limit
    end = start + limit
    paginated = items[start:end]

    serialized = PublicElectricianProfileSerializer(paginated, many=True).data

    return api_success(
        data=serialized,
        message='Service providers found matching criteria.',
        meta={
            'total': total,
            'page': page,
            'limit': limit,
            'totalPages': math.ceil(total / limit) if total > 0 else 1
        }
    )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def favorites_list_view(request):
    favs = (
        Favorite.objects.filter(customer=request.user)
        .select_related('electrician__user')
        .prefetch_related('electrician__services__category')
    )
    profiles = [f.electrician for f in favs if f.electrician]
    return api_success(data=PublicElectricianProfileSerializer(profiles, many=True).data)

@api_view(['POST', 'DELETE'])
@permission_classes([IsAuthenticated])
def toggle_favorite_view(request, id):
    profile = ElectricianProfile.objects.filter(id=id).first()
    if not profile:
        return api_error('Specialist not found', code='NOT_FOUND', status_code=404)

    if request.method == 'DELETE':
        Favorite.objects.filter(customer=request.user, electrician=profile).delete()
        return api_success(data={'isFavorite': False}, message='Removed from favorites.')

    fav, created = Favorite.objects.get_or_create(customer=request.user, electrician=profile)
    return api_success(data={'isFavorite': True, 'id': str(fav.id)}, message='Added to favorites.', status_code=201 if created else 200)
