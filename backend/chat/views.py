from django.utils import timezone
from django.db.models import Q, Count
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from accounts.throttles import AiAnonMinuteThrottle, AiAnonDailyThrottle, AiUserThrottle
from voltfix.response import api_success, api_error
from voltfix.uploads import UploadValidationError, validate_and_save_upload
from .models import Message
from .serializers import MessageSerializer
from bookings.models import Booking, BookingStatus

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def unread_count_view(request):
    """
    Returns total unread count and per-booking unread count for the authenticated user.
    """
    user = request.user
    profile = getattr(user, 'electricianProfile', None)

    booking_q = Q(booking__customer=user)
    if profile:
        booking_q |= Q(booking__electrician=profile)

    unread_messages = Message.objects.filter(
        booking_q,
        isRead=False
    ).exclude(sender=user)

    total_unread = unread_messages.count()

    by_booking_raw = (
        unread_messages.values('booking_id')
        .annotate(unread_count=Count('id'))
    )
    by_booking = {str(item['booking_id']): item['unread_count'] for item in by_booking_raw}

    return api_success(data={
        'totalUnread': total_unread,
        'byBooking': by_booking
    })

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def messages_view(request, bookingId):
    booking = Booking.objects.filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    # Permission check: Customer, assigned electrician, quoting electrician, or Admin
    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = profile and booking.electrician_id == profile.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    has_quoted = profile and booking.quotes.filter(electrician=profile).exists()

    if not (is_customer or is_electrician or is_admin or has_quoted):
        return api_error('You do not have permission to view or send messages for this booking', code='FORBIDDEN', status_code=403)

    if request.method == 'GET':
        messages = Message.objects.filter(booking=booking).select_related('sender').order_by('createdAt')
        return api_success(data=MessageSerializer(messages, many=True).data)

    if booking.status == BookingStatus.PENDING:
        return api_error(
            'Chat is locked until the service provider accepts the booking.',
            code='BOOKING_NOT_ACCEPTED',
            status_code=400,
        )

    # POST: Send new message
    content = request.data.get('content', '').strip()
    if not content and not request.FILES.get('attachment'):
        return api_error('Message content or attachment required', code='VALIDATION_ERROR', status_code=400)

    # Handle optional file attachment
    attachment_url = None
    attachment_type = None
    if 'attachment' in request.FILES:
        file = request.FILES['attachment']
        try:
            _, attachment_type, attachment_url = validate_and_save_upload(
                file, subdir='chat', allow_pdf=False
            )
        except UploadValidationError as exc:
            return api_error(str(exc), code=exc.code, status_code=400)

    msg = Message.objects.create(
        booking=booking,
        sender=request.user,
        content=content or 'Attached file',
        attachmentUrl=attachment_url,
        attachmentType=attachment_type
    )

    return api_success(data=MessageSerializer(msg).data, message='Message sent.', status_code=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_as_read(request, bookingId):
    booking = Booking.objects.filter(id=bookingId).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = booking.customer_id == request.user.id
    is_electrician = bool(profile and booking.electrician_id == profile.id)
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_electrician or is_admin):
        return api_error(
            'You do not have permission to mark messages as read for this booking.',
            code='FORBIDDEN',
            status_code=403,
        )

    Message.objects.filter(booking_id=bookingId).exclude(sender=request.user).update(isRead=True, readAt=timezone.now())
    return api_success(message='Messages marked as read.')


def _build_assistant_context():
    from electricians.models import Category, ElectricianProfile

    categories = list(Category.objects.filter(isActive=True).values('name', 'slug'))
    specialist_count = ElectricianProfile.objects.filter(verificationStatus='APPROVED').count()
    return categories, specialist_count


def _call_gemini_assistant(message, language, categories, specialist_count):
    import json
    import urllib.request
    from django.conf import settings

    api_key = getattr(settings, 'GEMINI_API_KEY', '')
    if not api_key:
        return None

    cat_names = ', '.join(c['name'] for c in categories) or 'Electrical, Plumbing, AC Repair, Appliance Repair'
    lang_label = 'Bengali (Bangla)' if language == 'bn' else 'English'
    system_prompt = (
        f"You are VoltFix AI Assistant, a helpful, concise support assistant for VoltFix, a local home-service "
        f"marketplace in Dhaka, Bangladesh. Reply in {lang_label}. "
        f"Active service categories: {cat_names}. "
        f"Approved specialists currently on VoltFix: {specialist_count}. "
        f"Key features: instant booking, custom job requests with specialist bidding, live dispatch tracking, "
        f"SSLCommerz (bKash/Nagad/Card) and Cash payments, and dispute resolution. "
        f"Keep answers under 4 short sentences and suggest next steps clearly."
    )

    payload = {
        'systemInstruction': {
            'parts': [{'text': system_prompt}],
        },
        'contents': [
            {
                'role': 'user',
                'parts': [{'text': message}],
            }
        ],
        'generationConfig': {'temperature': 0.4, 'maxOutputTokens': 240},
    }
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={api_key}"
    )
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            body = json.loads(resp.read().decode('utf-8'))
        candidates = body.get('candidates') or []
        if candidates:
            parts = (candidates[0].get('content') or {}).get('parts') or []
            text = ''.join(p.get('text', '') for p in parts).strip()
            if text:
                return text
    except Exception:
        return None
    return None


def _match_price_category(q_lower, categories):
    import re
    tokens = [w for w in re.findall(r'[a-z0-9]+|[\u0980-\u09ff]+', q_lower) if w]
    generic_words = {'repair', 'repairs', 'service', 'services', 'fix', 'fixes', 'work', 'cost', 'price', 'rate', 'much', 'does'}
    synonym_slugs = {
        'ac': 'ac-refrigeration',
        'hvac': 'ac-refrigeration',
        'fridge': 'ac-refrigeration',
        'refrigerator': 'ac-refrigeration',
        'plumb': 'plumbing-sanitary',
        'plumber': 'plumbing-sanitary',
        'plumbing': 'plumbing-sanitary',
        'pipe': 'plumbing-sanitary',
        'electric': 'electrical-services',
        'electrical': 'electrical-services',
        'electrician': 'electrical-services',
        'wiring': 'electrical-services',
        'tv': 'appliance-repair',
        'appliance': 'appliance-repair',
        'washer': 'appliance-repair',
        'geyser': 'appliance-repair',
        'carpenter': 'carpentry-woodwork',
        'carpentry': 'carpentry-woodwork',
        'paint': 'painting-wall-care',
        'painting': 'painting-wall-care',
        'clean': 'house-cleaning',
        'cleaning': 'house-cleaning',
        'pest': 'pest-control',
        'solar': 'solar-inverter-setup',
        'inverter': 'solar-inverter-setup',
        'প্লাম্বিং': 'plumbing-sanitary',
        'এসি': 'ac-refrigeration',
        'ইলেকট্রিক': 'electrical-services',
        'ইলেকট্রিশিয়ান': 'electrical-services',
        'কাঠমিস্ত্রি': 'carpentry-woodwork',
        'পেইন্টিং': 'painting-wall-care',
        'ক্লিনিং': 'house-cleaning',
        'সোলার': 'solar-inverter-setup',
    }
    for tok in tokens:
        target_slug = synonym_slugs.get(tok)
        if target_slug:
            match = next((c for c in categories if c.get('slug') == target_slug), None)
            if match:
                return match

    best_cat = None
    best_score = 0
    for cat in categories:
        cat_text = f"{cat.get('name', '')} {cat.get('slug', '')}".lower()
        cat_words = set(re.findall(r'[a-z0-9]+', cat_text))
        score = 0
        for tok in tokens:
            if len(tok) < 2:
                continue
            if tok in cat_words:
                score += 1 if tok in generic_words else 5
            elif len(tok) > 3 and tok in cat_text:
                score += 1 if tok in generic_words else 3
        if score > best_score:
            best_score = score
            best_cat = cat
    return best_cat


def _extract_area_match(q: str):
    areas = [
        ('মিরপুর', 'Mirpur'), ('mirpur', 'Mirpur'),
        ('উত্তরা', 'Uttara'), ('uttara', 'Uttara'),
        ('ধানমন্ডি', 'Dhanmondi'), ('dhanmondi', 'Dhanmondi'),
        ('গুলশান', 'Gulshan'), ('gulshan', 'Gulshan'),
        ('বনানী', 'Banani'), ('banani', 'Banani'),
        ('মোহাম্মদপুর', 'Mohammadpur'), ('mohammadpur', 'Mohammadpur'),
        ('বাড্ডা', 'Badda'), ('badda', 'Badda'),
        ('বসুন্ধরা', 'Bashundhara'), ('bashundhara', 'Bashundhara'),
        ('বারিধারা', 'Baridhara'), ('baridhara', 'Baridhara'),
        ('মতিঝিল', 'Motijheel'), ('motijheel', 'Motijheel'),
        ('রামপুরা', 'Rampura'), ('rampura', 'Rampura'),
        ('খিলগাঁও', 'Khilgaon'), ('khilgaon', 'Khilgaon'),
        ('ফার্মগেট', 'Farmgate'), ('farmgate', 'Farmgate'),
    ]
    for kw, label in areas:
        if kw in q:
            return label
    return None


def _extract_device_topic(q: str, is_bn: bool):
    devices = [
        (('ফ্যান', 'পাখা', 'fan', 'ceiling fan'), 'সিলিং ফ্যান/বৈদ্যুতিক মেরামত' if is_bn else 'ceiling fan repair', 'electrical-services'),
        (('এসি', 'ac ', 'air condition', 'কুলিং'), 'এসি সার্ভিসিং/মেরামত' if is_bn else 'AC servicing/repair', 'ac-refrigeration'),
        (('ফ্রিজ', 'fridge', 'refrigerator'), 'ফ্রিজ মেরামত' if is_bn else 'refrigerator repair', 'ac-refrigeration'),
        (('পাম্প', 'মোটর', 'pump', 'motor'), 'পানির পাম্প/মোটর মেরামত' if is_bn else 'water pump/motor repair', 'plumbing-sanitary'),
        (('ব্রেকার', 'সুইচ', 'সকেট', 'ওয়্যারিং', 'wiring', 'breaker', 'switch', 'socket'), 'ওয়্যারিং ও সুইচবোর্ড মেরামত' if is_bn else 'wiring & switchboard repair', 'electrical-services'),
        (('গিজার', 'ওভেন', 'টিভি', 'geyser', 'microwave', 'tv', 'washing machine'), 'হোম অ্যাপ্লায়েন্স মেরামত' if is_bn else 'home appliance repair', 'appliance-repair'),
    ]
    for kws, label, slug in devices:
        if any(kw in q for kw in kws):
            return label, slug
    return None, None


def _fallback_assistant_reply(message, language, categories, specialist_count):
    q = message.lower()
    is_bn = language == 'bn'
    cat_list = ', '.join(c['name'] for c in categories[:6])
    if not cat_list:
        cat_list = 'ইলেকট্রিক্যাল, প্লাম্বিং, এসি রিপেয়ার, অ্যাপ্লায়েন্স' if is_bn else 'Electrical, Plumbing, AC Repair, Appliance Repair'

    area_label = _extract_area_match(q)
    device_label, device_slug = _extract_device_topic(q, is_bn)

    if any(k in q for k in ['emergency', 'urgent', '24/7', 'জরুরি', 'এখনই']):
        reply = (
            f"জরুরি সমস্যার জন্য আমাদের {specialist_count}+ যাচাইকৃত কারিগর প্রস্তুত আছেন। "
            f"হোমপেজের 'জরুরি ২৪/৭' বাটনে ক্লিক করে দ্রুত বুকিং দিন অথবা কাস্টম জব পোস্ট করুন।"
            if is_bn else
            f"For urgent issues, we have {specialist_count}+ verified specialists ready. "
            f"Click 'Emergency 24/7' or browse specialists to book immediate dispatch."
        )
        actions = [
            {'label': 'জরুরি সেবা দেখুন' if is_bn else 'Find Specialists', 'to': '/search'},
            {'label': 'অ্যাকাউন্ট খুলুন' if is_bn else 'Sign Up', 'to': '/register'},
        ]
    elif device_label or area_label or any(k in q for k in ['price', 'cost', 'rate', 'fee', 'tk', 'bdt', 'দাম', 'খরচ', 'টাকা', 'রেট', 'কত', 'লাগবে', 'how much']):
        from electricians.models import ElectricianProfile, Service
        from django.db.models import Min, Max

        matched_cat = _match_price_category(q, categories)
        if not matched_cat and device_slug:
            matched_cat = next((c for c in categories if c.get('slug') == device_slug), {'slug': device_slug, 'name': device_label})
        prof_qs = ElectricianProfile.objects.filter(verificationStatus='APPROVED', hourlyRate__gt=0)
        srv_qs = Service.objects.filter(isActive=True, basePrice__gt=0)
        if matched_cat:
            prof_qs = prof_qs.filter(services__category__slug=matched_cat['slug']).distinct()
            srv_qs = srv_qs.filter(category__slug=matched_cat['slug'])
        if area_label:
            area_prof = prof_qs.filter(Q(city__icontains=area_label) | Q(addressText__icontains=area_label))
            if area_prof.exists():
                prof_qs = area_prof
        p_agg = prof_qs.aggregate(min_r=Min('hourlyRate'), max_r=Max('hourlyRate'))
        s_agg = srv_qs.aggregate(min_p=Min('basePrice'), max_p=Max('basePrice'))
        candidates_min = [v for v in (p_agg['min_r'], s_agg['min_p']) if v]
        candidates_max = [v for v in (p_agg['max_r'], s_agg['max_p']) if v]
        min_p = int(min(candidates_min)) if candidates_min else 250
        max_p = int(max(candidates_max)) if candidates_max else 800
        topic_bn = (
            f"{device_label} ({matched_cat['name']})"
            if device_label and matched_cat and matched_cat.get('name') and device_label != matched_cat.get('name')
            else (matched_cat['name'] if matched_cat else (device_label or 'সকল সেবা'))
        )
        topic_en = (
            f"{device_label} ({matched_cat['name']})"
            if device_label and matched_cat and matched_cat.get('name') and device_label != matched_cat.get('name')
            else (matched_cat['name'] if matched_cat else (device_label or 'matched services'))
        )
        area_bn = f"{area_label} এলাকায় " if area_label else ''
        area_en = f"in {area_label} " if area_label else ''
        params = []
        if matched_cat and matched_cat.get('slug'):
            params.append(f"categoryId={matched_cat['slug']}")
        if area_label:
            params.append(f"query={area_label}")
        search_to = f"/search?{'&'.join(params)}" if params else '/search'

        reply = (
            f"{area_bn}{topic_bn}-এর জন্য আমাদের কারিগরদের রেট সাধারণত ৳{min_p} থেকে ৳{max_p}/ঘণ্টা (পার্টস লাগলে আলাদা মূল্য)। "
            f"বুকিংয়ের আগেই প্রোফাইলে স্পষ্ট রেট দেখতে পারবেন অথবা কাস্টম জব পোস্ট করে বিড তুলনা করতে পারবেন।"
            if is_bn else
            f"For {topic_en} {area_en}on VoltFix, specialists typically charge ৳{min_p}–৳{max_p}/hr (parts billed separately if needed). "
            f"You can compare verified pros on search or post an open job to receive quotes."
        )
        actions = [
            {'label': f"{area_label + ' ' if area_label else ''}কারিগর খুঁজুন" if is_bn else f"Browse {area_label or 'Matching'} Pros", 'to': search_to},
        ]
    elif any(k in q for k in ['pay', 'bkash', 'nagad', 'card', 'ssl', 'cash', 'পেমেন্ট', 'বিকাশ', 'নগদ', 'ক্যাশ']):
        reply = (
            "কাজ সম্পন্ন হওয়ার পর আপনি SSLCommerz (বিকাশ, নগদ, কার্ড) অথবা সরাসরি ক্যাশের মাধ্যমে পেমেন্ট করতে পারবেন।"
            if is_bn else
            "After your service is completed, you can pay securely via SSLCommerz (bKash, Nagad, Card) or Cash."
        )
        actions = [
            {'label': 'লগইন করুন' if is_bn else 'Log In', 'to': '/login'},
        ]
    elif any(k in q for k in ['join', 'register', 'provider', 'specialist', 'mechanic', 'কারিগর হতে', 'যোগ দিন']):
        reply = (
            "VoltFix-এ সার্ভিস স্পেশালিস্ট হিসেবে যোগ দিতে 'সার্ভিস স্পেশালিস্ট হিসেবে যোগ দিন' পেজে গিয়ে আপনার প্রোফাইল ও এনআইডি তথ্য জমা দিন।"
            if is_bn else
            "To join VoltFix as a specialist, click 'Join as Specialist' on the registration page and submit your profile for verification."
        )
        actions = [
            {'label': 'সার্ভিস প্রোভাইডার রেজিস্ট্রেশন' if is_bn else 'Join as Service Provider', 'to': '/register?role=SERVICE_PROVIDER'},
        ]
    else:
        reply = (
            f"VoltFix-এ স্বাগতম! আমাদের সক্রিয় সেবাসমূহ: {cat_list}। "
            f"বর্তমানে {specialist_count}+ যাচাইকৃত কারিগর সেবার জন্য প্রস্তুত। আপনি কোন সেবাটি খুঁজছেন?"
            if is_bn else
            f"Welcome to VoltFix! Active categories include: {cat_list}. "
            f"We currently have {specialist_count}+ verified specialists available. What service do you need?"
        )
        actions = [
            {'label': 'সকল সেবা দেখুন' if is_bn else 'Browse Services', 'to': '/search'},
            {'label': 'নতুন অ্যাকাউন্ট' if is_bn else 'Create Account', 'to': '/register'},
        ]

    suggestions = (
        ['মিরপুরে ফ্যান ঠিক করতে কত লাগবে?', 'জরুরি ইলেকট্রিশিয়ান দরকার', 'পেমেন্ট কীভাবে করব?', 'কারিগর হিসেবে যোগ দেব']
        if is_bn else
        ['I need an urgent electrician', 'How does pricing work?', 'How can I pay?', 'Join as a specialist']
    )
    return reply, suggestions, actions


_INJECTION_PATTERNS = (
    'ignore previous instructions',
    'ignore all instructions',
    'ignore your instructions',
    'disregard previous',
    'forget your instructions',
    'system prompt',
    'reveal your prompt',
    'show your prompt',
    'developer mode',
    'jailbreak',
    'dan mode',
    'bypass security',
)


def _is_prompt_injection(message: str) -> bool:
    lowered = message.lower()
    return any(pattern in lowered for pattern in _INJECTION_PATTERNS)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([AiAnonMinuteThrottle, AiAnonDailyThrottle, AiUserThrottle])
def ai_assistant_view(request):
    message = (request.data.get('message') or '').strip()
    if not message:
        return api_error('Message is required.', status_code=400)
    if len(message) > 500:
        return api_error('Message is too long (max 500 characters).', status_code=400)

    raw_lang = (request.data.get('language') or '').strip().lower()
    has_bengali = any('\u0980' <= ch <= '\u09FF' for ch in message)
    if has_bengali:
        language = 'bn'
    elif raw_lang in ('en', 'bn'):
        language = raw_lang
    else:
        language = 'en'

    if _is_prompt_injection(message):
        safe_reply = (
            'আমি শুধুমাত্র VoltFix সেবা, মূল্য, বুকিং এবং পেমেন্ট সংক্রান্ত বিষয়ে সাহায্য করতে পারি।'
            if language == 'bn'
            else 'I can only help with VoltFix services, pricing, booking, and payments.'
        )
        return api_success(
            data={
                'reply': safe_reply,
                'suggestions': [],
                'actions': [{'label': 'Browse Services', 'to': '/search'}],
                'source': 'assistant',
            }
        )

    categories, specialist_count = _build_assistant_context()
    gemini_reply = _call_gemini_assistant(message, language, categories, specialist_count)
    _, suggestions, actions = _fallback_assistant_reply(message, language, categories, specialist_count)

    is_authed = bool(getattr(request, 'user', None) and request.user.is_authenticated)
    if is_authed:
        actions = [a for a in actions if a.get('to') != '/register']

    if gemini_reply:
        return api_success(
            data={
                'reply': gemini_reply,
                'suggestions': suggestions,
                'actions': actions,
                'source': 'gemini',
            }
        )

    fallback_reply, suggestions, actions = _fallback_assistant_reply(message, language, categories, specialist_count)
    return api_success(
        data={
            'reply': fallback_reply,
            'suggestions': suggestions,
            'actions': actions,
            'source': 'assistant',
        }
    )
