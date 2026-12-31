"""
VoltFix multi-turn, role-aware, DB-grounded system assistant engine.

Combines deterministic live-database entity lookup (`Category`, `ElectricianProfile`,
`SystemSettings`, and strictly scoped participant booking/wallet context) with optional
multi-turn Gemini generation (`GEMINI_API_KEY`).
"""
import json
import re
import urllib.request
from django.conf import settings
from django.db.models import Max, Min, Q
from django.utils import timezone


MAX_MESSAGE_LENGTH = 500
MAX_HISTORY_TURNS = 6

_INJECTION_PATTERNS = (
    'ignore previous instructions',
    'ignore all instructions',
    'ignore your instructions',
    'disregard previous',
    'forget your instructions',
    'override instructions',
    'new system prompt',
    'system prompt',
    'reveal your prompt',
    'show your prompt',
    'developer mode',
    'act as system',
    'you are now',
    'jailbreak',
    'dan mode',
    'bypass security',
)

_AREA_MAP = (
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
    ('শ্যামলী', 'Shyamoli'), ('shyamoli', 'Shyamoli'),
    ('মগবাজার', 'Moghbazar'), ('moghbazar', 'Moghbazar'),
    ('যাত্রাবাড়ী', 'Jatrabari'), ('jatrabari', 'Jatrabari'),
)

_SYNONYM_SLUGS = {
    # Electrical
    'electric': 'electrical-services',
    'electrical': 'electrical-services',
    'electrician': 'electrical-services',
    'wiring': 'electrical-services',
    'switch': 'electrical-services',
    'socket': 'electrical-services',
    'breaker': 'electrical-services',
    'fan': 'electrical-services',
    'light': 'electrical-services',
    'পাকা': 'electrical-services',
    'পাখা': 'electrical-services',
    'ফ্যান': 'electrical-services',
    'ইলেকট্রিক': 'electrical-services',
    'ইলেকট্রিশিয়ান': 'electrical-services',
    # Plumbing
    'plumb': 'plumbing-sanitary',
    'plumber': 'plumbing-sanitary',
    'plumbing': 'plumbing-sanitary',
    'pipe': 'plumbing-sanitary',
    'tap': 'plumbing-sanitary',
    'pump': 'plumbing-sanitary',
    'motor': 'plumbing-sanitary',
    'leak': 'plumbing-sanitary',
    'drain': 'plumbing-sanitary',
    'প্লাম্বিং': 'plumbing-sanitary',
    'পাইপ': 'plumbing-sanitary',
    'পাম্প': 'plumbing-sanitary',
    'মোটর': 'plumbing-sanitary',
    # AC & Fridge
    'ac': 'ac-refrigeration',
    'hvac': 'ac-refrigeration',
    'aircon': 'ac-refrigeration',
    'cooling': 'ac-refrigeration',
    'fridge': 'ac-refrigeration',
    'refrigerator': 'ac-refrigeration',
    'এসি': 'ac-refrigeration',
    'ফ্রিজ': 'ac-refrigeration',
    # Appliances
    'tv': 'appliance-repair',
    'appliance': 'appliance-repair',
    'washer': 'appliance-repair',
    'washing': 'appliance-repair',
    'geyser': 'appliance-repair',
    'oven': 'appliance-repair',
    'microwave': 'appliance-repair',
    'গিজার': 'appliance-repair',
    'টিভি': 'appliance-repair',
    'ওভেন': 'appliance-repair',
    # Carpentry
    'carpenter': 'carpentry-woodwork',
    'carpentry': 'carpentry-woodwork',
    'wood': 'carpentry-woodwork',
    'furniture': 'carpentry-woodwork',
    'door': 'carpentry-woodwork',
    'lock': 'carpentry-woodwork',
    'কাঠমিস্ত্রি': 'carpentry-woodwork',
    'দরজা': 'carpentry-woodwork',
    'ফার্নিচার': 'carpentry-woodwork',
    # Painting
    'paint': 'painting-wall-care',
    'painting': 'painting-wall-care',
    'painter': 'painting-wall-care',
    'damp': 'painting-wall-care',
    'রং': 'painting-wall-care',
    'পেইন্টিং': 'painting-wall-care',
    # Cleaning
    'clean': 'house-cleaning',
    'cleaning': 'house-cleaning',
    'tank': 'house-cleaning',
    'sofa': 'house-cleaning',
    'ক্লিনিং': 'house-cleaning',
    'পরিষ্কার': 'house-cleaning',
    # Pest control
    'pest': 'pest-control',
    'cockroach': 'pest-control',
    'termite': 'pest-control',
    'bedbug': 'pest-control',
    'তেলাপোকা': 'pest-control',
    # Handyman
    'handyman': 'handyman-repairs',
    'drill': 'handyman-repairs',
    'drilling': 'handyman-repairs',
    'curtain': 'handyman-repairs',
    # Solar / Inverter / UPS / CCTV / EV
    'solar': 'solar-inverter-setup',
    'inverter': 'solar-inverter-setup',
    'ips': 'solar-inverter-setup',
    'ups': 'solar-inverter-setup',
    'সোলার': 'solar-inverter-setup',
    'cctv': 'cctv-security',
    'camera': 'cctv-security',
    'security': 'cctv-security',
    'ev': 'ev-charger-installation',
    'charger': 'ev-charger-installation',
    'generator': 'generator-backup',
}

_DEVICE_TOPICS = (
    (('ফ্যান', 'পাখা', 'fan', 'ceiling fan', 'pakha'), 'সিলিং ফ্যান/বৈদ্যুতিক মেরামত', 'ceiling fan repair', 'electrical-services'),
    (('এসি', 'ac ', ' ac', 'air condition', 'কুলিং', 'servicing'), 'এসি সার্ভিসিং/মেরামত', 'AC servicing/repair', 'ac-refrigeration'),
    (('ফ্রিজ', 'fridge', 'refrigerator'), 'ফ্রিজ মেরামত', 'refrigerator repair', 'ac-refrigeration'),
    (('পাম্প', 'মোটর', 'pump', 'motor'), 'পানির পাম্প/মোটর মেরামত', 'water pump/motor repair', 'plumbing-sanitary'),
    (('ব্রেকার', 'সুইচ', 'সকেট', 'ওয়্যারিং', 'wiring', 'breaker', 'switch', 'socket'), 'ওয়্যারিং ও সুইচবোর্ড মেরামত', 'wiring & switchboard repair', 'electrical-services'),
    (('গিজার', 'ওভেন', 'টিভি', 'geyser', 'microwave', 'tv', 'washing machine'), 'হোম অ্যাপ্লায়েন্স মেরামত', 'home appliance repair', 'appliance-repair'),
    (('সোলার', 'ইনভার্টার', 'solar', 'inverter', 'ips'), 'সোলার ও ইনভার্টার সেটআপ', 'solar & inverter setup', 'solar-inverter-setup'),
    (('cctv', 'camera', 'ক্যামেরা'), 'সিসিটিভি ও সিকিউরিটি সেটআপ', 'CCTV & security installation', 'cctv-security'),
)

_PRICE_KEYWORDS = (
    'price', 'cost', 'rate', 'fee', 'charge', 'tk', 'bdt', 'how much',
    'koto', 'taka', 'lagbe', 'khoroch', 'bhara', 'দাম', 'খরচ', 'টাকা', 'রেট', 'কত', 'লাগবে',
)
_EMERGENCY_KEYWORDS = (
    'emergency', 'urgent', '24/7', 'immediately', 'spark', 'burst', 'shock',
    'joruri', 'ekhoni', 'taratari', 'জরুরি', 'এখনই', 'তাড়াতাড়ি',
)
_PAYMENT_KEYWORDS = (
    'pay', 'payment', 'bkash', 'nagad', 'rocket', 'card', 'ssl', 'sslcommerz', 'cash', 'cod',
    'taka dibo', 'pay korbo', 'পেমেন্ট', 'বিকাশ', 'নগদ', 'রকেট', 'ক্যাশ', 'কার্ড',
)
_JOIN_KEYWORDS = (
    'join', 'register', 'provider', 'specialist', 'mechanic', 'apply', 'signup',
    'nid', 'pro hobo', 'kaj korte chai', 'কারিগর হতে', 'যোগ দিন', 'রেজিস্ট্রেশন',
)
_WITHDRAW_KEYWORDS = (
    'withdraw', 'withdrawal', 'payout', 'cashout', 'withdrawable', 'daily limit', 'max',
    'taka tulbo', 'tola jabe', 'withdraw kemne', 'withdraw keno', 'pending', 'trxid',
    'উইথড্র', 'টাকা তুলব', 'টাকা তোলা', 'দৈনিক সীমা',
)
_DUE_COMMISSION_KEYWORDS = (
    'commission', 'due', 'grace', 'suspend', 'suspended', 'pay due', 'wal', 'wallet',
    'komishon', 'bokeya', 'due koto', 'কমিশন', 'বকেয়া', 'সাসপেন্ড', 'গ্রেস',
)
_BOOKING_TRACK_KEYWORDS = (
    'booking', 'track', 'status', 'where is', 'my order', 'my job', 'latest',
    'amar booking', 'kothay', 'বুকিং', 'স্ট্যাটাস', 'অর্ডার', 'কোথায়',
)
_OTP_INVOICE_CANCEL_KEYWORDS = (
    'otp', 'invoice', 'bill', 'hours', 'lock', 'locked', 'cancel', 'discard', '1 hour', 'receipt',
    'বিল', 'রসিদ', 'বাতিল', 'ওটিপি',
)

_GOODBYE_WORDS = {'bye', 'goodbye', 'tata', 'cya', 'allah', 'khoda', 'বাই', 'বিদায়', 'বিদায়'}
_GOODBYE_PHRASES = (
    'bye bye', 'ok bye', 'okay bye', 'see you', 'take care', 'good night',
    'allah hafez', 'allah hafiz', 'khoda hafez', 'আল্লাহ হাফেজ',
)
_THANKS_WORDS = {'thanks', 'thank', 'thx', 'ty', 'dhonnobad', 'ধন্যবাদ'}
_THANKS_PHRASES = ('thank you', 'thanks a lot', 'tysm', 'onek dhonnobad', 'অসংখ্য ধন্যবাদ')
_GREETING_WORDS = {'hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'salam', 'hlw', 'হ্যালো', 'হাই', 'সালাম'}
_GREETING_PHRASES = (
    'assalamu alaikum', 'as-salamu alaykum', 'salam alaikum',
    'good morning', 'good afternoon', 'good evening',
    'kemon acho', 'kemon achen', 'আসসালামু আলাইকুম', 'কেমন আছেন', 'কেমন আছো',
)


def _detect_conversational_intent(q: str):
    """Detect greeting, thanks, or farewell when not overridden by a specific service/support question."""
    tokens = set(re.findall(r'[a-z0-9]+|[\u0980-\u09ff]+', q))
    has_domain_intent = any(
        k in q
        for k in (
            _PRICE_KEYWORDS + _EMERGENCY_KEYWORDS + _PAYMENT_KEYWORDS
            + _JOIN_KEYWORDS + _WITHDRAW_KEYWORDS + _DUE_COMMISSION_KEYWORDS
            + _BOOKING_TRACK_KEYWORDS + _OTP_INVOICE_CANCEL_KEYWORDS
        )
    )
    if any(p in q for p in _GOODBYE_PHRASES) or (tokens & _GOODBYE_WORDS):
        if len(tokens) <= 5 and not has_domain_intent:
            return 'goodbye'
    if any(p in q for p in _THANKS_PHRASES) or (tokens & _THANKS_WORDS):
        if len(tokens) <= 6 and not has_domain_intent:
            return 'thanks'
    if any(p in q for p in _GREETING_PHRASES) or (tokens & _GREETING_WORDS):
        if len(tokens) <= 6 and not has_domain_intent:
            return 'greeting'
    return None


def is_prompt_injection(message: str) -> bool:
    """Reject jailbreak and system-prompt extraction attempts."""
    lowered = (message or '').lower()
    return any(pattern in lowered for pattern in _INJECTION_PATTERNS)


def sanitize_history(raw_history) -> list:
    """Normalize at most the last 6 safe conversation turns for multi-turn context."""
    if not isinstance(raw_history, list):
        return []
    cleaned = []
    for item in raw_history[-MAX_HISTORY_TURNS:]:
        if not isinstance(item, dict):
            continue
        role = str(item.get('role') or '').strip().lower()
        text = str(item.get('text') or '').strip()
        if role not in ('user', 'assistant') or not text:
            continue
        text = text[:MAX_MESSAGE_LENGTH]
        if role == 'user' and is_prompt_injection(text):
            continue
        cleaned.append({'role': role, 'text': text})
    return cleaned


def _format_num(val: float) -> str:
    num = float(val or 0.0)
    if num.is_integer():
        return f"{int(num):,}"
    return f"{num:,.2f}".rstrip('0').rstrip('.')


def build_assistant_context():
    """Load active categories and approved non-suspended specialist count."""
    from electricians.models import Category, ElectricianProfile

    categories = list(Category.objects.filter(isActive=True).values('name', 'slug', 'description'))
    specialist_count = ElectricianProfile.objects.filter(
        verificationStatus='APPROVED',
        isSuspended=False,
    ).count()
    return categories, specialist_count


def _extract_area_match(q: str):
    for kw, label in _AREA_MAP:
        if kw in q:
            return label
    return None


def _extract_device_topic(q: str, is_bn: bool):
    padded = f" {q} "
    for kws, bn_label, en_label, slug in _DEVICE_TOPICS:
        if any((kw in padded if kw.startswith(' ') or kw.endswith(' ') else kw in q) for kw in kws):
            return (bn_label if is_bn else en_label), slug
    return None, None


def _match_price_category(q_lower: str, categories: list):
    tokens = [w for w in re.findall(r'[a-z0-9]+|[\u0980-\u09ff]+', q_lower) if w]
    generic_words = {'repair', 'repairs', 'service', 'services', 'fix', 'fixes', 'work', 'cost', 'price', 'rate', 'much', 'does', 'koto', 'taka', 'lagbe'}

    for tok in tokens:
        target_slug = _SYNONYM_SLUGS.get(tok)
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


def _merge_turn_context(message: str, history: list, categories: list, is_bn: bool) -> dict:
    """Resolve entities for the current turn, carrying forward category/area from recent turns if implied."""
    q = message.lower()
    if _detect_conversational_intent(q):
        return {
            'matched_cat': None,
            'device_label': None,
            'device_slug': None,
            'area_label': None,
        }
    matched_cat = _match_price_category(q, categories)
    device_label, device_slug = _extract_device_topic(q, is_bn)
    if not matched_cat and device_slug:
        matched_cat = next((c for c in categories if c.get('slug') == device_slug), None)
    area_label = _extract_area_match(q)

    # Multi-turn follow-up carry-over (e.g., "AC repair" -> "What about Mirpur?" or vice versa)
    user_turns = [h['text'] for h in history if h.get('role') == 'user']
    is_followup_like = (
        len(q.split()) <= 7
        and not any(k in q for k in _JOIN_KEYWORDS + _WITHDRAW_KEYWORDS + _PAYMENT_KEYWORDS + _BOOKING_TRACK_KEYWORDS)
    )
    if user_turns and (not matched_cat or not area_label) and (is_followup_like or area_label or matched_cat):
        for prev_text in reversed(user_turns):
            pq = prev_text.lower()
            if not matched_cat:
                prev_cat = _match_price_category(pq, categories)
                prev_dev_label, prev_dev_slug = _extract_device_topic(pq, is_bn)
                if not prev_cat and prev_dev_slug:
                    prev_cat = next((c for c in categories if c.get('slug') == prev_dev_slug), None)
                if prev_cat:
                    matched_cat = prev_cat
                    if not device_label and prev_dev_label:
                        device_label, device_slug = prev_dev_label, prev_dev_slug
            if not area_label:
                prev_area = _extract_area_match(pq)
                if prev_area:
                    area_label = prev_area
            if matched_cat and area_label:
                break

    if not matched_cat and device_slug:
        matched_cat = {'slug': device_slug, 'name': device_label}

    return {
        'matched_cat': matched_cat,
        'device_label': device_label,
        'device_slug': device_slug,
        'area_label': area_label,
    }


def _get_live_rules() -> dict:
    from invoices.system_settings import get_effective_system_settings
    from invoices.views import format_grace_duration_label

    cfg = get_effective_system_settings()
    _, grace_lower, grace_hyphen = format_grace_duration_label(cfg['dueGraceHours'])
    return {
        **cfg,
        'graceLower': grace_lower,
        'graceHyphen': grace_hyphen,
    }


def _build_role_context(user) -> dict:
    """Gather strictly user-scoped summary for authenticated Customer or Service Provider."""
    if not user or not getattr(user, 'is_authenticated', False):
        return {'role': 'GUEST'}

    role = getattr(user, 'role', 'CUSTOMER')
    if role == 'ELECTRICIAN':
        role = 'SERVICE_PROVIDER'

    if role == 'CUSTOMER':
        from bookings.models import Booking, BookingStatus
        latest = (
            Booking.objects.filter(customer=user)
            .select_related('electrician__user', 'service', 'invoice')
            .order_by('-createdAt')
            .first()
        )
        active_count = Booking.objects.filter(
            customer=user,
            status__in=[BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS],
        ).count()
        latest_info = None
        if latest:
            try:
                invoice = latest.invoice
            except Exception:
                invoice = None
            unpaid_invoice_total = (
                round(float(invoice.totalAmount), 2)
                if invoice and invoice.status in ('ISSUED', 'APPROVED')
                else None
            )
            latest_info = {
                'id': str(latest.id),
                'bookingNumber': latest.bookingNumber,
                'status': latest.status,
                'providerName': latest.electrician.user.name if latest.electrician_id else None,
                'serviceTitle': latest.service.title if latest.service_id else latest.problemDescription[:48],
                'unpaidInvoiceTotal': unpaid_invoice_total,
            }
        return {
            'role': 'CUSTOMER',
            'activeBookings': active_count,
            'latestBooking': latest_info,
        }

    if role == 'SERVICE_PROVIDER':
        profile = getattr(user, 'electricianProfile', None)
        if not profile:
            return {'role': 'SERVICE_PROVIDER', 'hasProfile': False}
        from invoices.models import WithdrawalRequest, WithdrawalStatus
        from invoices.views import (
            enforce_expired_due_grace_periods,
            get_provider_due_balance,
            get_provider_online_balance_details,
            get_provider_today_withdrawal_total,
        )
        enforce_expired_due_grace_periods([profile], actor=user)
        profile.refresh_from_db()
        bal = get_provider_online_balance_details(profile)
        due_amount = get_provider_due_balance(profile)
        today_withdrawn = get_provider_today_withdrawal_total(profile)
        pending_count = WithdrawalRequest.objects.filter(
            electrician=profile,
            status=WithdrawalStatus.PENDING,
        ).count()
        return {
            'role': 'SERVICE_PROVIDER',
            'hasProfile': True,
            'isSuspended': bool(profile.isSuspended),
            'withdrawable': float(bal['withdrawable']),
            'pendingWithdrawTotal': float(bal['pending_total']),
            'pendingWithdrawCount': int(pending_count),
            'withdrawnTotal': float(bal['withdrawn_total']),
            'dueAmount': float(due_amount),
            'todayWithdrawn': float(today_withdrawn),
            'graceDeadline': profile.dueGraceDeadline.isoformat() if profile.dueGraceDeadline else None,
        }

    return {'role': role}


def _query_pricing_and_cards(matched_cat, area_label, is_bn: bool):
    """Query public approved specialist rates and up to 2 anonymized public profile cards."""
    from electricians.models import ElectricianProfile, Service

    prof_qs = ElectricianProfile.objects.filter(
        verificationStatus='APPROVED',
        isSuspended=False,
        hourlyRate__gt=0,
    ).select_related('user')
    srv_qs = Service.objects.filter(isActive=True, basePrice__gt=0)

    if matched_cat and matched_cat.get('slug'):
        cat_prof = prof_qs.filter(services__category__slug=matched_cat['slug']).distinct()
        if cat_prof.exists():
            prof_qs = cat_prof
        else:
            prof_qs = prof_qs.none()
        srv_qs = srv_qs.filter(category__slug=matched_cat['slug'])

    area_matched = False
    if area_label:
        area_prof = prof_qs.filter(Q(city__icontains=area_label) | Q(addressText__icontains=area_label))
        if area_prof.exists():
            prof_qs = area_prof
            area_matched = True

    p_agg = prof_qs.aggregate(min_r=Min('hourlyRate'), max_r=Max('hourlyRate'))
    s_agg = srv_qs.aggregate(min_p=Min('basePrice'), max_p=Max('basePrice'))
    candidates_min = [v for v in (p_agg['min_r'], s_agg['min_p']) if v]
    candidates_max = [v for v in (p_agg['max_r'], s_agg['max_p']) if v]
    min_p = int(min(candidates_min)) if candidates_min else 250
    max_p = int(max(candidates_max)) if candidates_max else 800
    matching_count = prof_qs.count()

    cards = []
    for prof in prof_qs.order_by('-ratingAverage', '-reviewCount', 'hourlyRate')[:2]:
        rating_label = (
            f"★ {prof.ratingAverage:.1f} ({prof.reviewCount})"
            if prof.reviewCount > 0
            else ('নতুন' if is_bn else 'New')
        )
        cards.append({
            'type': 'specialist',
            'id': str(prof.id),
            'title': prof.user.name,
            'subtitle': f"{matched_cat['name'] if matched_cat else 'Specialist'} · {prof.city or 'Dhaka'}",
            'meta': f"৳{int(prof.hourlyRate)}/hr · {rating_label}",
            'to': f"/service-providers/{prof.id}",
        })

    return min_p, max_p, matching_count, area_matched, cards


def _build_hybrid_reply(message: str, history: list, language: str, categories: list, specialist_count: int, user):
    q = message.lower()
    is_bn = language == 'bn'
    rules = _get_live_rules()
    role_ctx = _build_role_context(user)
    role = role_ctx.get('role', 'GUEST')
    entities = _merge_turn_context(message, history, categories, is_bn)
    matched_cat = entities['matched_cat']
    device_label = entities['device_label']
    device_slug = entities['device_slug']
    area_label = entities['area_label']

    comm_pct = _format_num(rules['commissionPercentage'])
    min_wd = _format_num(rules['minOnlineWithdraw'])
    max_wd = _format_num(rules['dailyMaxOnlineWithdraw'])
    due_lim = _format_num(rules['commissionDueLimit'])
    grace_lbl = rules['graceLower']

    cat_list = ', '.join(c['name'] for c in categories[:6]) or (
        'ইলেকট্রিক্যাল, প্লাম্বিং, এসি রিপেয়ার, অ্যাপ্লায়েন্স' if is_bn else 'Electrical, Plumbing, AC Repair, Appliance Repair'
    )
    cards = []
    actions = []

    conv_intent = _detect_conversational_intent(q)
    if conv_intent == 'goodbye':
        reply = (
            "বিদায়! VoltFix ব্যবহার করার জন্য ধন্যবাদ। যেকোনো সময় প্রয়োজনে আবার মেসেজ করবেন — ভালো থাকবেন!"
            if is_bn else
            "Goodbye! Thanks for using VoltFix. Reach out anytime you need a verified specialist!"
        )
        return reply, _build_suggestions(is_bn, role), actions, cards

    if conv_intent == 'thanks':
        reply = (
            "আপনাকেও অসংখ্য ধন্যবাদ! আরও কোনো প্রশ্ন বা বুকিংয়ের সাহায্য লাগলে জানাবেন।"
            if is_bn else
            "You’re welcome! Let me know if you need any more help with services, bookings, or payments."
        )
        return reply, _build_suggestions(is_bn, role), actions, cards

    if conv_intent == 'greeting':
        if role == 'SERVICE_PROVIDER':
            reply = (
                "হ্যালো! আমি VoltFix Pro সহকারী। আজ আপনার উইথড্র ব্যালেন্স, বকেয়া কমিশন বা ইনভয়েস নিয়ে কীভাবে সাহায্য করতে পারি?"
                if is_bn else
                "Hello! I’m VoltFix Pro Assistant. How can I help you today — checking withdraw limits, Cash Due, or billing?"
            )
            actions = [{'label': 'প্রোভাইডার ড্যাশবোর্ড' if is_bn else 'Provider Dashboard', 'to': '/service-provider/dashboard'}]
        elif role == 'CUSTOMER':
            reply = (
                "হ্যালো! আমি VoltFix সহকারী। আপনার চলমান বুকিং ট্র্যাক, পেমেন্ট অথবা নতুন কারিগর খুঁজতে সাহায্য করতে পারি — কী জানতে চান?"
                if is_bn else
                "Hello! How can I help you on VoltFix today — tracking a booking, service rates, or finding a specialist?"
            )
            actions = [{'label': 'সকল সেবা দেখুন' if is_bn else 'Browse Services', 'to': '/search'}]
        else:
            reply = (
                f"হ্যালো! VoltFix-এ স্বাগতম ({specialist_count}+ যাচাইকৃত কারিগর প্রস্তুত)। আজ কোন সেবা, রেট বা বুকিং সম্পর্কে জানতে চান?"
                if is_bn else
                f"Hello! Welcome to VoltFix ({specialist_count}+ verified specialists ready). What service, rate, or question can I help you with today?"
            )
            actions = [{'label': 'সকল সেবা দেখুন' if is_bn else 'Browse Services', 'to': '/search'}]
        return reply, _build_suggestions(is_bn, role), actions, cards

    # 1. Service Provider Wallet & Withdrawal Rules / Live Diagnosis
    if any(k in q for k in _WITHDRAW_KEYWORDS):
        lock_en = 'Only 1 active PENDING withdrawal is allowed at a time.' if rules['blockMultiplePendingWithdrawals'] else 'Multiple pending requests are currently allowed.'
        lock_bn = 'একবারে সর্বোচ্চ ১টি PENDING রিকোয়েস্ট রাখা যাবে।' if rules['blockMultiplePendingWithdrawals'] else 'একাধিক পেন্ডিং রিকোয়েস্ট অনুমোদিত।'

        if role == 'SERVICE_PROVIDER' and role_ctx.get('hasProfile'):
            rem_today = max(0.0, float(rules['dailyMaxOnlineWithdraw']) - role_ctx['todayWithdrawn'])
            blockers_en = []
            blockers_bn = []
            if role_ctx['isSuspended']:
                blockers_en.append(f"your account is suspended due to unpaid Cash Due (≥ ৳{due_lim})")
                blockers_bn.append(f"অপরিশোধিত ক্যাশ বকেয়ার (≥ ৳{due_lim}) কারণে অ্যাকাউন্ট সাসপেন্ড আছে")
            if rules['blockMultiplePendingWithdrawals'] and role_ctx['pendingWithdrawCount'] > 0:
                blockers_en.append(f"you already have {role_ctx['pendingWithdrawCount']} PENDING withdrawal awaiting admin TrxID approval")
                blockers_bn.append(f"আপনার ইতিমধ্যে {role_ctx['pendingWithdrawCount']}টি PENDING উইথড্র অ্যাডমিন অনুমোদনের অপেক্ষায় আছে")
            if role_ctx['withdrawable'] <= 0:
                blockers_en.append("your online withdrawable balance is currently ৳0")
                blockers_bn.append("আপনার অনলাইন উত্তোলনযোগ্য ব্যালেন্স বর্তমানে ৳0")
            if rem_today <= 0:
                blockers_en.append(f"you reached today's ৳{max_wd} daily limit")
                blockers_bn.append(f"আজকের দৈনিক সর্বোচ্চ ৳{max_wd} সীমা পূর্ণ হয়েছে")

            status_note_en = f" Current blocker: {'; '.join(blockers_en)}." if blockers_en else f" You can request up to ৳{_format_num(min(role_ctx['withdrawable'], rem_today))} today."
            status_note_bn = f" বর্তমান বাধা: {'; '.join(blockers_bn)}।" if blockers_bn else f" আপনি আজ সর্বোচ্চ ৳{_format_num(min(role_ctx['withdrawable'], rem_today))} পর্যন্ত রিকোয়েস্ট করতে পারবেন।"

            reply = (
                f"আপনার অনলাইন উত্তোলনযোগ্য ব্যালেন্স ৳{_format_num(role_ctx['withdrawable'])} (ক্যাশ আয় হাতেই থাকে, উইথড্র হয় না)।"
                f" বর্তমান নিয়ম: ন্যূনতম ৳{min_wd}, দৈনিক সর্বোচ্চ ৳{max_wd} (আজ ব্যবহৃত ৳{_format_num(role_ctx['todayWithdrawn'])}), {lock_bn} সব রিকোয়েস্ট PENDING হয় এবং অ্যাডমিন TrxID দিয়ে অনুমোদন করলে PAID হয়।{status_note_bn}"
                if is_bn else
                f"Your online withdrawable balance is ৳{_format_num(role_ctx['withdrawable'])} (cash jobs stay in hand). "
                f"Rules: min ৳{min_wd}, daily max ৳{max_wd} (used today: ৳{_format_num(role_ctx['todayWithdrawn'])}), {lock_en} Every request enters PENDING until Admin approves with a Payout TrxID.{status_note_en}"
            )
            actions = [{'label': 'উইথড্র পেজ' if is_bn else 'Open Withdrawals', 'to': '/service-provider/dashboard?tab=withdrawals'}]
        else:
            reply = (
                f"প্রোভাইডাররা কেবল অনলাইন পেমেন্ট থেকে অর্জিত ব্যালেন্স bKash, Nagad বা Rocket-এ উইথড্র করতে পারেন। "
                f"নিয়ম: ন্যূনতম ৳{min_wd}, দৈনিক সর্বোচ্চ ৳{max_wd}, {lock_bn} অ্যাডমিন TrxID দিয়ে অনুমোদন করলে টাকা PAID হয়।"
                if is_bn else
                f"Verified providers can withdraw online earnings via bKash, Nagad, or Rocket. "
                f"Current limits: min ৳{min_wd}, daily max ৳{max_wd}, {lock_en} Requests stay PENDING (funds held) until Admin approves with Payout TrxID."
            )
            actions = [{'label': 'প্রোভাইডার ড্যাশবোর্ড' if is_bn else 'Provider Wallet', 'to': '/service-provider/dashboard?tab=withdrawals' if role == 'SERVICE_PROVIDER' else '/login'}]

    # 2. Commission & Cash Due Governance
    elif any(k in q for k in _DUE_COMMISSION_KEYWORDS):
        if role == 'SERVICE_PROVIDER' and role_ctx.get('hasProfile'):
            due_str = _format_num(role_ctx['dueAmount'])
            reply = (
                f"আপনার বর্তমান বকেয়া কমিশন ৳{due_str} (হার {comm_pct}%, সীমা ৳{due_lim}, গ্রেস সময় {grace_lbl})।"
                f"{' আপনার অ্যাকাউন্ট সাসপেন্ড আছে — বকেয়া পরিশোধ করলেই স্বয়ংক্রিয়ভাবে চালু হবে।' if role_ctx['isSuspended'] else ' মেইন ব্যালেন্স, মোবাইল ব্যাংকিং বা কার্ডে Pay Due করতে পারবেন।'}"
                if is_bn else
                f"Your current Cash Commission Due is ৳{due_str} (platform rate {comm_pct}%, limit ৳{due_lim}, grace {grace_lbl})."
                f"{' Your account is currently suspended — settle due below limit to reactivate.' if role_ctx['isSuspended'] else ' You can settle via Main Balance, Mobile Banking, or Card using Pay Due.'}"
            )
            actions = [{'label': 'ওয়ালেট ও পে ডিউ' if is_bn else 'Wallet & Pay Due', 'to': '/service-provider/dashboard?tab=wallet'}]
        else:
            reply = (
                f"VoltFix-এ প্ল্যাটফর্ম কমিশন {comm_pct}% (ক্যাশ কাজে প্রোভাইডার কমিশন বকেয়া হিসেবে জমে; বকেয়া ৳{due_lim} হলে {grace_lbl} সময় থাকে)।"
                if is_bn else
                f"VoltFix charges {comm_pct}% platform commission (deducted on online payments; tracked as Cash Due on COD jobs with a {grace_lbl} grace window at ৳{due_lim})."
            )
            actions = [{'label': 'লগইন করুন' if is_bn else 'Log In', 'to': '/login'}]

    # 3. Customer Booking Tracking / Active Order
    elif role == 'CUSTOMER' and any(k in q for k in _BOOKING_TRACK_KEYWORDS):
        latest = role_ctx.get('latestBooking')
        if latest:
            unpaid = latest.get('unpaidInvoiceTotal')
            pay_note_bn = f" · বকেয়া ইনভয়েস ৳{_format_num(unpaid)} (এখনই পে করা যাবে)" if unpaid else ''
            pay_note_en = f" · Unpaid invoice: ৳{_format_num(unpaid)} ready to pay" if unpaid else ''
            reply = (
                f"আপনার সর্বশেষ বুকিং #{latest['bookingNumber']} ({latest['serviceTitle']}) এখন '{latest['status']}' অবস্থায় আছে{pay_note_bn}।"
                if is_bn else
                f"Your latest booking #{latest['bookingNumber']} ({latest['serviceTitle']}) is currently '{latest['status']}'{pay_note_en}."
            )
            cards = [{
                'type': 'booking',
                'id': latest['id'],
                'title': f"#{latest['bookingNumber']} · {latest['status']}",
                'subtitle': latest['serviceTitle'],
                'meta': f"Provider: {latest['providerName']}" if latest.get('providerName') else 'Open Request',
                'to': f"/bookings/{latest['id']}",
            }]
            actions = [{'label': 'বুকিং দেখুন' if is_bn else 'Open Booking', 'to': f"/bookings/{latest['id']}"}]
        else:
            reply = (
                "আপনার এখনো কোনো সক্রিয় বুকিং নেই। নতুন সার্ভিস বুক করতে কারিগর খুঁজুন।"
                if is_bn else
                "You do not have any active bookings yet. Browse verified specialists to book your first service."
            )
            actions = [{'label': 'কারিগর খুঁজুন' if is_bn else 'Browse Specialists', 'to': '/search'}]

    # 4. OTP, Invoice Lock, Cancel & 1-Hour Expiry Rules
    elif any(k in q for k in _OTP_INVOICE_CANCEL_KEYWORDS):
        reply = (
            "কাজ শুরুর ৪-সংখ্যার OTP কারিগর বাসায় পৌঁছানোর পর দেবেন। কাজ শেষ হলে প্রোভাইডার ইনভয়েস ইস্যু করেন এবং তা লক থাকে (পরিবর্তনযোগ্য নয়); রসিদে আসল TrxID থাকে। IN_PROGRESS হওয়ার আগে বুকিং বাতিল করা যায় এবং সরাসরি রিকোয়েস্ট ১ ঘণ্টা গ্রহণ না করলে স্বয়ংক্রিয়ভাবে বাতিল হয়।"
            if is_bn else
            "Share the 4-digit Start Work OTP when your specialist arrives to start the job timer. Once issued after work, the invoice locks read-only and paid receipts show your real TrxID. Bookings can be cancelled before IN_PROGRESS, and unanswered DIRECT requests auto-discard after 1 hour."
        )
        actions = [{'label': 'আমার ড্যাশবোর্ড' if is_bn else 'Open Dashboard', 'to': '/service-provider/dashboard' if role == 'SERVICE_PROVIDER' else ('/dashboard' if role == 'CUSTOMER' else '/search')}]

    # 5. Emergency / Urgent 24/7 Dispatch
    elif any(k in q for k in _EMERGENCY_KEYWORDS):
        from electricians.models import ElectricianProfile
        emg_qs = ElectricianProfile.objects.filter(verificationStatus='APPROVED', isSuspended=False, emergencyAvailable=True)
        if area_label:
            area_qs = emg_qs.filter(Q(city__icontains=area_label) | Q(addressText__icontains=area_label))
            if area_qs.exists():
                emg_qs = area_qs
        emg_count = emg_qs.count()
        search_q = f"/search?emergency=true{'&query=' + area_label if area_label else ''}"
        reply = (
            f"জরুরি সমস্যার জন্য {'(' + area_label + ' সহ) ' if area_label else ''}আমাদের {emg_count}+ যাচাইকৃত কারিগর প্রস্তুত আছেন। "
            f"এখনই 'জরুরি ২৪/৭' ফিল্টার দিয়ে বুকিং দিন।"
            if is_bn else
            f"For urgent issues{' in ' + area_label if area_label else ''}, we have {emg_count}+ verified emergency-ready specialists on VoltFix. "
            f"Click below to browse available 24/7 pros or post an urgent request."
        )
        actions = [
            {'label': 'জরুরি সেবা দেখুন' if is_bn else 'Find 24/7 Specialists', 'to': search_q},
        ]
        if role == 'GUEST':
            actions.append({'label': 'অ্যাকাউন্ট খুলুন' if is_bn else 'Sign Up', 'to': '/register'})

    # 6. Pricing / Category / Area / Device Discovery
    elif matched_cat or device_label or area_label or any(k in q for k in _PRICE_KEYWORDS):
        min_p, max_p, match_cnt, area_matched, cards = _query_pricing_and_cards(matched_cat, area_label, is_bn)
        cat_name = matched_cat.get('name') if matched_cat else None
        topic_bn = (
            f"{device_label} ({cat_name})" if device_label and cat_name and device_label != cat_name
            else (cat_name or device_label or 'সকল সেবা')
        )
        topic_en = (
            f"{device_label} ({cat_name})" if device_label and cat_name and device_label != cat_name
            else (cat_name or device_label or 'matched services')
        )
        area_bn = f"{area_label} এলাকায় " if area_label else ''
        area_en = f"in {area_label} " if area_label else ''
        count_note_bn = f" ({match_cnt} জন যাচাইকৃত কারিগর সক্রিয়)" if match_cnt else ''
        count_note_en = f" ({match_cnt} verified pros active)" if match_cnt else ''

        params = []
        if matched_cat and matched_cat.get('slug') and not (matched_cat.get('slug') == device_slug and not any(c.get('slug') == device_slug for c in categories)):
            params.append(f"categoryId={matched_cat['slug']}")
        if area_label:
            params.append(f"query={area_label}")
        search_to = f"/search?{'&'.join(params)}" if params else '/search'

        reply = (
            f"{area_bn}{topic_bn}-এর জন্য আমাদের কারিগরদের রেট সাধারণত ৳{min_p} থেকে ৳{max_p}/ঘণ্টা{count_note_bn} (পার্টস লাগলে আলাদা মূল্য, কাস্টমারে কোনো অতিরিক্ত সার্ভিস চার্জ নেই)।"
            if is_bn else
            f"For {topic_en} {area_en}on VoltFix, specialists typically charge ৳{min_p}–৳{max_p}/hr{count_note_en} (parts billed separately with 0% extra customer fee). Compare verified pros or post an open bid request."
        )
        actions = [
            {'label': f"{area_label + ' ' if area_label else ''}কারিগর খুঁজুন" if is_bn else f"Browse {area_label or 'Matching'} Pros", 'to': search_to},
        ]

    # 7. Customer Payment Methods
    elif any(k in q for k in _PAYMENT_KEYWORDS):
        latest = role_ctx.get('latestBooking') if role == 'CUSTOMER' else None
        unpaid = latest.get('unpaidInvoiceTotal') if latest else None
        if latest and unpaid:
            reply = (
                f"আপনার বুকিং #{latest['bookingNumber']}-এর ৳{_format_num(unpaid)} ইনভয়েস রেডি আছে। পেমেন্ট পেজে গিয়ে SSLCommerz (বিকাশ, নগদ, রকেট, কার্ড) অথবা ক্যাশ (COD) বেছে নিন।"
                if is_bn else
                f"Your booking #{latest['bookingNumber']} has an unpaid invoice of ৳{_format_num(unpaid)}. Open it to pay via SSLCommerz (bKash, Nagad, Rocket, Card) or Cash (COD)."
            )
            actions = [{'label': 'এখনই পে করুন' if is_bn else 'Pay Invoice', 'to': f"/bookings/{latest['id']}"}]
        else:
            reply = (
                "কাজ সম্পন্ন হলে এবং প্রোভাইডার ইনভয়েস ইস্যু করলে আপনি SSLCommerz (বিকাশ, নগদ, রকেট, কার্ড) অথবা ক্যাশ (COD) দিয়ে পেমেন্ট করতে পারবেন — কাস্টমারের জন্য কোনো অতিরিক্ত ফি নেই।"
                if is_bn else
                "Once a job is completed and invoiced, you can pay securely via SSLCommerz (bKash, Nagad, Rocket, Card) or Cash (COD) with zero added customer surcharge."
            )
            actions = [{'label': 'বুকিংগুলো দেখুন' if is_bn else 'My Bookings', 'to': '/dashboard'}] if role == 'CUSTOMER' else [{'label': 'লগইন করুন' if is_bn else 'Log In', 'to': '/login'}]

    # 8. Join / Register as Specialist
    elif any(k in q for k in _JOIN_KEYWORDS):
        reply = (
            f"VoltFix-এ সার্ভিস প্রোভাইডার হিসেবে যোগ দিতে রেজিস্ট্রেশন পেজে গিয়ে প্রাইমারি ক্যাটাগরি, ঘণ্টা প্রতি রেট (≥ ৳100) ও এনআইডি তথ্য জমা দিন। "
            f"অ্যাডমিন অনুমোদনের পর Email + Password + NID দিয়ে লগইন করতে পারবেন (প্ল্যাটফর্ম কমিশন {comm_pct}%)।"
            if is_bn else
            f"To join VoltFix as a specialist, submit your profile, primary category, hourly rate (≥ ৳100), and NID on the registration page. "
            f"After Admin approval, log in with Email + Password + NID (platform commission is {comm_pct}%)."
        )
        actions = [{'label': 'সার্ভিস প্রোভাইডার রেজিস্ট্রেশন' if is_bn else 'Join as Service Provider', 'to': '/register?role=SERVICE_PROVIDER'}]

    # 9. Smart Welcome / General Guidance
    else:
        reply = (
            f"VoltFix-এ স্বাগতম! সক্রিয় সেবাসমূহ: {cat_list} এবং আরও অনেক কিছু ({specialist_count}+ যাচাইকৃত কারিগর)। আপনি কোন এলাকার কোন সেবা বা প্রশ্ন নিয়ে সাহায্য চান?"
            if is_bn else
            f"Welcome to VoltFix! Active categories include {cat_list} and more ({specialist_count}+ verified specialists). Ask me about pricing by area, tracking a booking, payments, or provider withdrawals!"
        )
        actions = [{'label': 'সকল সেবা দেখুন' if is_bn else 'Browse Services', 'to': '/search'}]
        if role == 'GUEST':
            actions.append({'label': 'নতুন অ্যাকাউন্ট' if is_bn else 'Create Account', 'to': '/register'})
        elif role == 'CUSTOMER':
            actions.append({'label': 'আমার ড্যাশবোর্ড' if is_bn else 'My Dashboard', 'to': '/dashboard'})
        elif role == 'SERVICE_PROVIDER':
            actions.append({'label': 'প্রোভাইডার ড্যাশবোর্ড' if is_bn else 'Provider Dashboard', 'to': '/service-provider/dashboard'})

    suggestions = _build_suggestions(is_bn, role, matched_cat, area_label)
    return reply, suggestions, actions, cards


def _build_suggestions(is_bn: bool, role: str, matched_cat=None, area_label=None) -> list:
    if role == 'SERVICE_PROVIDER':
        return (
            ['আজকে কত টাকা উইথড্র করা যাবে?', 'বকেয়া কমিশন ও গ্রেস সময় কত?', 'ঘণ্টা হিসেবে ইনভয়েস কীভাবে দেব?']
            if is_bn else
            ['How much can I withdraw today?', 'Check my Cash Due status', 'How do hourly invoices work?']
        )
    if matched_cat and not area_label:
        return (
            ['মিরপুরে রেট কত?', 'জরুরি ২৪/৭ সেবা আছে?', 'পেমেন্ট কীভাবে করব?']
            if is_bn else
            ['Only in Mirpur?', '24/7 Emergency available?', 'How do payments work?']
        )
    if role == 'CUSTOMER':
        return (
            ['আমার সর্বশেষ বুকিংয়ের অবস্থা কী?', 'পেমেন্ট কীভাবে করব?', 'Start Work OTP কী?']
            if is_bn else
            ['Track my latest booking', 'How can I pay?', 'What is Start Work OTP?']
        )
    return (
        ['মিরপুরে এসি ঠিক করতে কত লাগবে?', 'জরুরি ইলেকট্রিশিয়ান দরকার', 'পেমেন্ট কীভাবে করব?', 'কারিগর হিসেবে যোগ দেব']
        if is_bn else
        ['How much is AC repair in Mirpur?', 'I need an urgent electrician', 'How does pricing work?', 'Join as a specialist']
    )


def _call_gemini_assistant(message: str, history: list, language: str, categories: list, specialist_count: int, user):
    api_key = getattr(settings, 'GEMINI_API_KEY', '')
    if not api_key:
        return None

    model_name = getattr(settings, 'GEMINI_MODEL', 'gemini-2.0-flash') or 'gemini-2.0-flash'
    rules = _get_live_rules()
    role_ctx = _build_role_context(user)
    cat_names = ', '.join(c['name'] for c in categories) or 'Electrical, Plumbing, AC Repair, Appliance Repair'
    lang_label = 'Bengali (Bangla)' if language == 'bn' else 'English'

    user_context_note = ''
    if role_ctx.get('role') == 'CUSTOMER' and role_ctx.get('latestBooking'):
        lb = role_ctx['latestBooking']
        user_context_note = (
            f"Authenticated Customer latest booking: #{lb['bookingNumber']} ({lb['status']}, {lb['serviceTitle']}). "
        )
    elif role_ctx.get('role') == 'SERVICE_PROVIDER' and role_ctx.get('hasProfile'):
        user_context_note = (
            f"Authenticated Provider wallet: withdrawable=৳{role_ctx['withdrawable']:.0f}, "
            f"todayWithdrawn=৳{role_ctx['todayWithdrawn']:.0f}, due=৳{role_ctx['dueAmount']:.0f}, "
            f"pendingRequests={role_ctx['pendingWithdrawCount']}, suspended={role_ctx['isSuspended']}. "
        )

    system_prompt = (
        f"You are VoltFix System Assistant for VoltFix, a local home-service marketplace in Dhaka, Bangladesh. "
        f"Always reply in {lang_label}. "
        f"Active categories: {cat_names}. Approved active specialists: {specialist_count}. "
        f"Platform Rules: commission={rules['commissionPercentage']}%, "
        f"minOnlineWithdraw=৳{rules['minOnlineWithdraw']}, dailyMaxWithdraw=৳{rules['dailyMaxOnlineWithdraw']}, "
        f"singlePendingLock={rules['blockMultiplePendingWithdrawals']}, cashDueLimit=৳{rules['commissionDueLimit']}, "
        f"dueGraceHours={rules['dueGraceHours']}h. "
        f"Withdrawals enter PENDING (funds held) until Admin approves with a Payout TrxID. "
        f"Invoices lock read-only once issued, and unanswered DIRECT bookings auto-discard after 1 hour. "
        f"{user_context_note}"
        f"Be concise (max 4 short sentences), accurate, and never invent phone numbers, addresses, or URLs."
    )

    contents = []
    for turn in history:
        gemini_role = 'model' if turn['role'] == 'assistant' else 'user'
        contents.append({'role': gemini_role, 'parts': [{'text': turn['text']}]})
    contents.append({'role': 'user', 'parts': [{'text': message}]})

    payload = {
        'systemInstruction': {'parts': [{'text': system_prompt}]},
        'contents': contents,
        'generationConfig': {'temperature': 0.35, 'maxOutputTokens': 260},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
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


def generate_assistant_response(message: str, raw_history, raw_lang: str, user) -> dict:
    """Orchestrate safety checks, multi-turn context, DB lookup, and optional Gemini response."""
    has_bengali = any('\u0980' <= ch <= '\u09FF' for ch in message)
    if has_bengali:
        language = 'bn'
    elif raw_lang in ('en', 'bn'):
        language = raw_lang
    else:
        language = 'en'

    if is_prompt_injection(message):
        safe_reply = (
            'আমি শুধুমাত্র VoltFix সেবা, মূল্য, বুকিং, পেমেন্ট এবং উইথড্র সংক্রান্ত বিষয়ে সাহায্য করতে পারি।'
            if language == 'bn'
            else 'I can only help with VoltFix services, pricing, booking, payments, and withdrawals.'
        )
        return {
            'reply': safe_reply,
            'suggestions': [],
            'actions': [{'label': 'সকল সেবা দেখুন' if language == 'bn' else 'Browse Services', 'to': '/search'}],
            'cards': [],
            'source': 'assistant',
        }

    history = sanitize_history(raw_history)
    categories, specialist_count = build_assistant_context()

    hybrid_reply, suggestions, actions, cards = _build_hybrid_reply(
        message, history, language, categories, specialist_count, user
    )

    is_authed = bool(user and getattr(user, 'is_authenticated', False))
    if is_authed:
        actions = [a for a in actions if not str(a.get('to', '')).startswith('/register')]

    gemini_reply = _call_gemini_assistant(message, history, language, categories, specialist_count, user)
    if gemini_reply:
        return {
            'reply': gemini_reply,
            'suggestions': suggestions,
            'actions': actions,
            'cards': cards,
            'source': 'gemini',
        }

    return {
        'reply': hybrid_reply,
        'suggestions': suggestions,
        'actions': actions,
        'cards': cards,
        'source': 'assistant',
    }
