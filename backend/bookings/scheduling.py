from datetime import timedelta, timezone as dt_timezone
from django.utils import timezone
from accounts.models import Notification
from .models import Booking, BookingStatus

BD_TZ = dt_timezone(timedelta(hours=6))
ACTIVE_RESERVED_STATUSES = (
    BookingStatus.ACCEPTED,
    BookingStatus.ON_THE_WAY,
    BookingStatus.IN_PROGRESS,
)
SCHEDULE_BUFFER_MINUTES = 30
UPCOMING_REMINDER_LEAD_MINUTES = 60


def _format_bd_time(dt_obj):
    raw = dt_obj.astimezone(BD_TZ).strftime('%I:%M %p')
    return raw.lstrip('0') or raw


def get_booking_window(scheduled_at, duration_min=60):
    """Return [start, end) busy interval including travel/buffer time."""
    dur = max(30, int(duration_min or 60))
    end_at = scheduled_at + timedelta(minutes=dur + SCHEDULE_BUFFER_MINUTES)
    return scheduled_at, end_at


def find_provider_schedule_conflict(electrician, scheduled_at, duration_min=60, exclude_booking_id=None):
    """Return the first confirmed booking whose reserved window overlaps [scheduled_at, end), or None."""
    if not electrician or not scheduled_at:
        return None
    req_start, req_end = get_booking_window(scheduled_at, duration_min)
    qs = Booking.objects.filter(
        electrician=electrician,
        status__in=ACTIVE_RESERVED_STATUSES,
        scheduledAt__gte=req_start - timedelta(hours=12),
        scheduledAt__lte=req_end,
    ).order_by('scheduledAt')
    if exclude_booking_id:
        qs = qs.exclude(id=exclude_booking_id)

    for candidate in qs:
        c_start, c_end = get_booking_window(candidate.scheduledAt, candidate.estimatedDurationMin)
        if c_start < req_end and c_end > req_start:
            return candidate
    return None


def format_conflict_details(conflict):
    """Serialize safe conflict timing details in Asia/Dhaka without leaking customer PII."""
    c_start, c_end = get_booking_window(conflict.scheduledAt, conflict.estimatedDurationMin)
    c_start_bd = c_start.astimezone(BD_TZ)
    start_str = _format_bd_time(c_start)
    end_str = _format_bd_time(c_end)
    return {
        'conflictDate': c_start_bd.strftime('%Y-%m-%d'),
        'conflictDateLabel': c_start_bd.strftime('%d %b %Y'),
        'conflictStart': c_start.isoformat(),
        'conflictEnd': c_end.isoformat(),
        'conflictTimeRange': f'{start_str} – {end_str}',
    }


def format_conflict_message(conflict, for_provider=False):
    info = format_conflict_details(conflict)
    if for_provider:
        return (
            f"Schedule conflict with Booking #{conflict.bookingNumber}: you are already booked on "
            f"{info['conflictDateLabel']} from {info['conflictTimeRange']}."
        )
    return (
        f"This specialist is not available at the selected time — already scheduled on "
        f"{info['conflictDateLabel']} from {info['conflictTimeRange']}. Please pick another time or specialist."
    )


def get_provider_booked_slots(electrician, from_dt=None, days=30):
    """Return sanitized future/ongoing reserved windows for public scheduling UI."""
    if not electrician:
        return []
    anchor = from_dt or timezone.now()
    window_start = anchor - timedelta(hours=3)
    window_end = anchor + timedelta(days=days)
    bookings = Booking.objects.filter(
        electrician=electrician,
        status__in=ACTIVE_RESERVED_STATUSES,
        scheduledAt__gte=window_start,
        scheduledAt__lte=window_end,
    ).order_by('scheduledAt')

    slots = []
    for b in bookings:
        s_dt, e_dt = get_booking_window(b.scheduledAt, b.estimatedDurationMin)
        s_bd = s_dt.astimezone(BD_TZ)
        slots.append({
            'start': s_dt.isoformat(),
            'end': e_dt.isoformat(),
            'date': s_bd.strftime('%Y-%m-%d'),
            'displayDate': s_bd.strftime('%d %b %Y'),
            'timeRange': f'{_format_bd_time(s_dt)} – {_format_bd_time(e_dt)}',
            'durationMin': max(30, int(b.estimatedDurationMin or 60)),
        })
    return slots


def dispatch_scheduled_job_reminders(user=None, bookings=None, now=None):
    """
    Create idempotent upcoming (<=60m before) and service-time reminder notifications
    for providers' confirmed scheduled bookings.
    """
    now = now or timezone.now()
    window_start = now - timedelta(minutes=30)
    window_end = now + timedelta(minutes=UPCOMING_REMINDER_LEAD_MINUTES)

    if bookings is not None:
        candidates = [
            b for b in bookings
            if b and b.status == BookingStatus.ACCEPTED
            and b.electrician_id
            and b.scheduledAt
            and window_start <= b.scheduledAt <= window_end
        ]
    elif user and getattr(user, 'role', '') in ('SERVICE_PROVIDER', 'ELECTRICIAN'):
        candidates = list(
            Booking.objects.filter(
                electrician__user=user,
                status=BookingStatus.ACCEPTED,
                scheduledAt__gte=window_start,
                scheduledAt__lte=window_end,
            ).select_related('customer', 'electrician__user')
        )
    else:
        return 0

    sent = 0
    for b in candidates:
        provider_user = getattr(b.electrician, 'user', None)
        if not provider_user or provider_user.id == b.customer_id:
            continue

        # Skip immediate "right now" dispatches created within 25 minutes of scheduledAt
        if b.createdAt and b.scheduledAt <= b.createdAt + timedelta(minutes=25) and now <= b.createdAt + timedelta(minutes=25):
            continue

        s_bd = b.scheduledAt.astimezone(BD_TZ)
        time_str = _format_bd_time(b.scheduledAt)
        date_str = s_bd.strftime('%d %b %Y')
        cust_name = getattr(b.customer, 'name', 'Customer')
        area = b.addressCity or 'Dhaka'

        if now >= b.scheduledAt:
            rem_type = 'SCHEDULE_REMINDER_DUE'
            title = f'Scheduled Work Starts Now: #{b.bookingNumber}'
            message = (
                f'It is time to serve your scheduled booking (#{b.bookingNumber}) with {cust_name} in {area} '
                f'(scheduled {date_str}, {time_str}). Tap On The Way when heading out.'
            )
        else:
            mins_left = max(1, int(round((b.scheduledAt - now).total_seconds() / 60)))
            rem_type = 'SCHEDULE_REMINDER_PRE'
            title = f'Upcoming Scheduled Job #{b.bookingNumber} at {time_str}'
            message = (
                f'Reminder: Confirmed job (#{b.bookingNumber}) with {cust_name} in {area} starts in '
                f'~{mins_left} min ({date_str}, {time_str}).'
            )

        from django.db import transaction
        with transaction.atomic():
            if Notification.objects.select_for_update().filter(
                user=provider_user,
                type=rem_type,
                entityType='BOOKING',
                entityId=str(b.id),
            ).exists():
                continue

            Notification.objects.create(
                user=provider_user,
                title=title,
                message=message,
                type=rem_type,
                entityType='BOOKING',
                entityId=str(b.id),
            )
            sent += 1

    return sent
