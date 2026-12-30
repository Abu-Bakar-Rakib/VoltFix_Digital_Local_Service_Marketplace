import hashlib
import hmac
import json
import random
import string
import urllib.parse
import urllib.request
import uuid
from datetime import datetime
from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect
from django.utils import timezone
from django.utils.html import escape
from django.db import transaction
from django.db.models import Q
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from voltfix.response import api_success, api_error
from .models import (
    Invoice,
    InvoiceStatus,
    Payment,
    PaymentStatus,
    CommissionLedger,
    CommissionStatus,
    WithdrawalMethod,
    WithdrawalStatus,
    WithdrawalRequest,
    SystemSettings,
)
from .system_settings import (
    get_commission_rate,
    get_suspend_limit,
    get_warn_limit,
    get_grace_hours,
    get_min_withdrawal_amount,
    get_daily_max_withdrawal_amount,
    get_block_multiple_pending_withdrawals,
    get_effective_system_settings,
)
from .serializers import (
    InvoiceSerializer,
    PaymentSerializer,
    CommissionLedgerSerializer,
    WithdrawalRequestSerializer,
)
from bookings.models import Booking, BookingStatus, BookingStatusHistory
from accounts.models import Notification, AuditLog


def format_grace_duration_label(grace_hours: float):
    if float(grace_hours) >= 24.0 and float(grace_hours) % 24.0 == 0.0:
        days = int(float(grace_hours) // 24)
        unit_title = 'Day' if days == 1 else 'Days'
        unit_lower = 'day' if days == 1 else 'days'
        return f'{days} {unit_title}', f'{days} {unit_lower}', f'{days}-day'
    hrs = int(grace_hours) if float(grace_hours).is_integer() else grace_hours
    return f'{hrs} Hours', f'{hrs} hours', f'{hrs}-hour'


def get_provider_today_withdrawal_total(profile, now=None) -> float:
    """Sum PENDING + COMPLETED withdrawal amounts created today in Asia/Dhaka timezone."""
    if not profile:
        return 0.0
    from datetime import timedelta
    from zoneinfo import ZoneInfo
    from django.db.models import Sum

    dhaka_tz = ZoneInfo('Asia/Dhaka')
    current = now or timezone.now()
    local_now = timezone.localtime(current, dhaka_tz) if timezone.is_aware(current) else current.replace(tzinfo=dhaka_tz)
    day_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1)

    total = WithdrawalRequest.objects.filter(
        electrician=profile,
        status__in=[WithdrawalStatus.PENDING, WithdrawalStatus.COMPLETED],
        createdAt__gte=day_start,
        createdAt__lt=day_end,
    ).aggregate(sum=Sum('amount'))['sum'] or 0.0
    return round(float(total), 2)


def get_withdrawal_review_threshold() -> float:
    try:
        return max(0.0, float(getattr(settings, 'WITHDRAWAL_REVIEW_THRESHOLD', 0.0)))
    except (TypeError, ValueError):
        return 0.0


def get_provider_reserved_withdrawal_total(profile) -> float:
    """Sum COMPLETED + PENDING withdrawals so pending payouts stay held from withdrawable balance."""
    if not profile:
        return 0.0
    from django.db.models import Sum
    total = WithdrawalRequest.objects.filter(
        electrician=profile,
        status__in=[WithdrawalStatus.COMPLETED, WithdrawalStatus.PENDING],
    ).aggregate(sum=Sum('amount'))['sum'] or 0.0
    return round(float(total), 2)


def get_provider_completed_withdrawal_stats(profile):
    """Return (total_completed_amount, completed_count) strictly for COMPLETED/PAID withdrawals."""
    if not profile:
        return 0.0, 0
    from django.db.models import Sum, Count
    agg = WithdrawalRequest.objects.filter(
        electrician=profile,
        status=WithdrawalStatus.COMPLETED,
    ).aggregate(sum=Sum('amount'), cnt=Count('id'))
    return round(float(agg['sum'] or 0.0), 2), int(agg['cnt'] or 0)


def get_provider_withdrawn_total(profile) -> float:
    total, _ = get_provider_completed_withdrawal_stats(profile)
    return total


def get_provider_netted_due_total(profile) -> float:
    if not profile:
        return 0.0
    from django.db.models import Sum
    total = WithdrawalRequest.objects.filter(
        electrician=profile,
    ).aggregate(sum=Sum('nettedDueAmount'))['sum'] or 0.0
    return round(float(total), 2)


def get_provider_dispute_held_online_amount(profile):
    """Sum net payouts from active online jobs that currently have an OPEN or UNDER_REVIEW dispute."""
    if not profile:
        return 0.0, []
    from django.db.models import Sum
    from reviews.models import Dispute, DisputeStatus
    open_disputes = list(
        Dispute.objects.filter(
            booking__electrician=profile,
            status__in=[DisputeStatus.OPEN, DisputeStatus.UNDER_REVIEW],
        ).select_related('booking')
    )
    if not open_disputes:
        return 0.0, []

    booking_ids = list({d.booking_id for d in open_disputes})
    disputed_numbers = sorted({
        d.booking.bookingNumber for d in open_disputes
        if d.booking and getattr(d.booking, 'bookingNumber', None)
    })

    online_disputed_entries = CommissionLedger.objects.filter(
        electrician=profile,
        booking_id__in=booking_ids,
    ).exclude(
        status=CommissionStatus.REVERSED,
    ).exclude(
        paymentMethod__in=['COD', 'CASH'],
    )
    if online_disputed_entries.exists():
        held = round(float(online_disputed_entries.aggregate(sum=Sum('netPayout'))['sum'] or 0.0), 2)
        return held, disputed_numbers

    if CommissionLedger.objects.filter(electrician=profile).exists():
        return 0.0, []

    completed_online_disputed = Payment.objects.filter(
        booking_id__in=booking_ids,
        booking__electrician=profile,
        status=PaymentStatus.COMPLETED,
    ).exclude(method__in=['COD', 'CASH']).distinct()
    held = round(
        float(sum(
            calculate_commission_split(
                p.amount,
                parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
            )[2]
            for p in completed_online_disputed
        )),
        2,
    )
    return (held, disputed_numbers) if held > 0 else (0.0, [])


def get_provider_online_balance_details(profile):
    if not profile:
        return {
            'online_net': 0.0,
            'withdrawn_total': 0.0,
            'reserved_total': 0.0,
            'pending_total': 0.0,
            'completed_count': 0,
            'netted_due_total': 0.0,
            'dispute_held_amount': 0.0,
            'disputed_bookings': [],
            'withdrawable': 0.0,
        }
    from django.db.models import Sum
    online_entries = CommissionLedger.objects.filter(
        electrician=profile,
    ).exclude(
        status=CommissionStatus.REVERSED,
    ).exclude(
        paymentMethod__in=['COD', 'CASH'],
    )
    if online_entries.exists():
        online_net = round(float(online_entries.aggregate(sum=Sum('netPayout'))['sum'] or 0.0), 2)
    else:
        has_any_ledger = CommissionLedger.objects.filter(electrician=profile).exists()
        if has_any_ledger:
            online_net = 0.0
        else:
            completed_online = Payment.objects.filter(
                booking__electrician=profile,
                status=PaymentStatus.COMPLETED,
            ).exclude(method__in=['COD', 'CASH']).distinct()
            online_net = round(
                float(sum(
                    calculate_commission_split(
                        p.amount,
                        parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
                    )[2]
                    for p in completed_online
                )),
                2,
            )
    reserved_total = get_provider_reserved_withdrawal_total(profile)
    withdrawn_total, completed_count = get_provider_completed_withdrawal_stats(profile)
    pending_total = round(max(0.0, reserved_total - withdrawn_total), 2)
    netted_due_total = get_provider_netted_due_total(profile)
    dispute_held_amount, disputed_bookings = get_provider_dispute_held_online_amount(profile)
    withdrawable = round(max(0.0, online_net - reserved_total - netted_due_total - dispute_held_amount), 2)
    return {
        'online_net': online_net,
        'withdrawn_total': withdrawn_total,
        'reserved_total': reserved_total,
        'pending_total': pending_total,
        'completed_count': completed_count,
        'netted_due_total': netted_due_total,
        'dispute_held_amount': dispute_held_amount,
        'disputed_bookings': disputed_bookings,
        'withdrawable': withdrawable,
    }


def get_provider_online_withdrawable_balance(profile):
    details = get_provider_online_balance_details(profile)
    return details['online_net'], details['withdrawn_total'], details['withdrawable']


def get_provider_due_balance(profile) -> float:
    if not profile:
        return 0.0
    due_rows = CommissionLedger.objects.filter(electrician=profile, status=CommissionStatus.DUE)
    return round(
        sum(max(0.0, float(r.commissionAmount or 0.0) - float(r.settledAmount or 0.0)) for r in due_rows),
        2,
    )


def compute_provider_total_balance(active_entries, withdrawn_total: float = 0.0) -> float:
    """Online jobs credit net payout minus withdrawals; cash jobs credit gross minus wallet-deducted due."""
    total = 0.0
    for entry in active_entries:
        method_upper = str(entry.paymentMethod or '').upper()
        is_cash = (
            method_upper in ('COD', 'CASH')
            or entry.status in (CommissionStatus.DUE, CommissionStatus.SETTLED, CommissionStatus.WAIVED)
        )
        if not is_cash:
            total += float(entry.netPayout or 0.0)
        else:
            wallet_deducted = float(getattr(entry, 'walletSettledAmount', 0.0) or 0.0)
            total += max(0.0, float(entry.grossAmount or 0.0) - wallet_deducted)
    return round(max(0.0, total - float(withdrawn_total or 0.0)), 2)


def compute_min_to_reactivate(due_amount: float, suspend_limit: float) -> float:
    if due_amount < suspend_limit:
        return 0.0
    return float(int(due_amount - suspend_limit) + 1)


def enforce_expired_due_grace_periods(profiles=None, actor=None):
    from electricians.models import ElectricianProfile
    now = timezone.now()
    qs = ElectricianProfile.objects.filter(
        isSuspended=False,
        dueGraceDeadline__isnull=False,
        dueGraceDeadline__lte=now,
    ).select_related('user')
    if profiles is not None:
        p_ids = [getattr(p, 'id', p) for p in profiles if p is not None]
        if not p_ids:
            return 0
        qs = qs.filter(id__in=p_ids)
    updated = 0
    for prof in list(qs):
        res = sync_provider_due_and_suspension(prof, actor=actor, now=now)
        if res.get('changed'):
            updated += 1
    return updated


def sync_provider_due_and_suspension(profile, actor=None, now=None):
    from datetime import timedelta, timezone as dt_timezone
    if not profile:
        return {
            'commissionDue': 0.0,
            'isSuspended': False,
            'dueGraceDeadline': None,
            'changed': False,
            'transition': None,
        }

    due_amount = get_provider_due_balance(profile)
    suspend_limit = get_suspend_limit()
    grace_hours = get_grace_hours()
    now = now or timezone.now()
    changed = False
    transition = None
    title_dur, msg_dur, hyphen_dur = format_grace_duration_label(grace_hours)

    if due_amount >= suspend_limit:
        if profile.isSuspended:
            pass
        elif profile.dueGraceDeadline is None:
            deadline = now + timedelta(hours=grace_hours)
            profile.dueGraceDeadline = deadline
            profile.save(update_fields=['dueGraceDeadline', 'updatedAt'])
            changed = True
            transition = 'GRACE_STARTED'
            bd_deadline = deadline.astimezone(dt_timezone(timedelta(hours=6)))
            deadline_str = bd_deadline.strftime('%d %b %Y, %I:%M %p')
            try:
                Notification.objects.create(
                    user=profile.user,
                    title=f'Action Required: Pay Commission Due Within {title_dur}',
                    message=(
                        f'Commission due ৳{due_amount:,.0f}. Pay within {msg_dur}, '
                        f'otherwise your account will be suspended and withdrawals disabled. Deadline: {deadline_str} (Asia/Dhaka).'
                    ),
                    type='SYSTEM',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                )
                AuditLog.objects.create(
                    user=actor or profile.user,
                    action='PROVIDER_DUE_GRACE_STARTED',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                    details={
                        'commissionDue': due_amount,
                        'dueLimit': suspend_limit,
                        'graceHours': grace_hours,
                        'dueGraceDeadline': deadline.isoformat(),
                    },
                )
            except Exception:
                pass
        elif now >= profile.dueGraceDeadline:
            min_pay = compute_min_to_reactivate(due_amount, suspend_limit)
            reason = (
                f'Commission due remained ৳{due_amount:,.0f} '
                f'(limit ৳{suspend_limit:,.0f}) past {msg_dur} grace deadline.'
            )
            profile.isSuspended = True
            profile.suspendedAt = now
            profile.suspendedReason = reason
            profile.save(update_fields=['isSuspended', 'suspendedAt', 'suspendedReason', 'updatedAt'])
            changed = True
            transition = 'SUSPENDED'
            try:
                Notification.objects.create(
                    user=profile.user,
                    title='Account Suspended — Due Grace Period Expired',
                    message=(
                        f'Your account was automatically suspended because cash commission due remained ৳{due_amount:,.0f} '
                        f'past the {hyphen_dur} deadline. Withdrawals and new jobs are blocked until you pay at least ৳{min_pay:,.0f}.'
                    ),
                    type='SYSTEM',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                )
                AuditLog.objects.create(
                    user=actor or profile.user,
                    action='PROVIDER_AUTO_SUSPENDED',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                    details={
                        'commissionDue': due_amount,
                        'dueLimit': suspend_limit,
                        'minToReactivate': min_pay,
                        'dueGraceDeadline': profile.dueGraceDeadline.isoformat() if profile.dueGraceDeadline else None,
                    },
                )
            except Exception:
                pass
    else:
        if profile.isSuspended:
            profile.isSuspended = False
            profile.suspendedAt = None
            profile.suspendedReason = None
            profile.dueGraceDeadline = None
            profile.save(update_fields=['isSuspended', 'suspendedAt', 'suspendedReason', 'dueGraceDeadline', 'updatedAt'])
            changed = True
            transition = 'REACTIVATED'
            try:
                Notification.objects.create(
                    user=profile.user,
                    title='Account Reactivated',
                    message=(
                        f'Your cash commission due is now ৳{due_amount:,.0f} (below ৳{suspend_limit:,.0f}). '
                        'Your account is active and visible in search again.'
                    ),
                    type='SYSTEM',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                )
                AuditLog.objects.create(
                    user=actor or profile.user,
                    action='PROVIDER_AUTO_REACTIVATED',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                    details={
                        'commissionDue': due_amount,
                        'dueLimit': suspend_limit,
                    },
                )
            except Exception:
                pass
        elif profile.dueGraceDeadline is not None:
            profile.dueGraceDeadline = None
            profile.save(update_fields=['dueGraceDeadline', 'updatedAt'])
            changed = True
            transition = 'GRACE_CLEARED'
            try:
                Notification.objects.create(
                    user=profile.user,
                    title='Due Grace Warning Cleared',
                    message=(
                        f'Your cash commission due is now ৳{due_amount:,.0f} (below ৳{suspend_limit:,.0f}). '
                        'Grace deadline cleared — your account stays active.'
                    ),
                    type='SYSTEM',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                )
                AuditLog.objects.create(
                    user=actor or profile.user,
                    action='PROVIDER_DUE_GRACE_CLEARED',
                    entityType='ElectricianProfile',
                    entityId=str(profile.id),
                    details={
                        'commissionDue': due_amount,
                        'dueLimit': suspend_limit,
                    },
                )
            except Exception:
                pass

    return {
        'commissionDue': due_amount,
        'isSuspended': bool(profile.isSuspended),
        'dueGraceDeadline': profile.dueGraceDeadline.isoformat() if profile.dueGraceDeadline else None,
        'changed': changed,
        'transition': transition,
    }


def calculate_commission_split(gross_amount: float, parts_cost: float = 0.0, labor_cost: float | None = None, rate_override: float | None = None):
    """Compute platform commission on labor/service only; parts_cost is 0% commission pass-through."""
    rate = float(rate_override) if rate_override is not None else get_commission_rate()
    gross = round(float(gross_amount or 0.0), 2)
    safe_parts = max(0.0, float(parts_cost or 0.0))
    use_explicit_labor = labor_cost is not None and (float(labor_cost) > 0 or safe_parts > 0)
    commissionable = max(0.0, float(labor_cost)) if use_explicit_labor else max(0.0, gross - safe_parts)
    commission = float(round(commissionable * rate))
    net_payout = round(max(0.0, gross - commission), 2)
    return gross, commission, net_payout, rate


def record_commission_entry(booking, invoice, payment, raw_method: str):
    if not booking or not booking.electrician or not booking.customer:
        return None
    inv_parts = float(invoice.partsCost or 0.0) if invoice else 0.0
    inv_labor = float(invoice.laborCost) if (invoice and invoice.laborCost is not None) else None
    locked_rate = float(invoice.commissionRate) if (invoice and getattr(invoice, 'commissionRate', None) is not None) else None
    gross, commission, net_payout, rate = calculate_commission_split(
        payment.amount,
        parts_cost=inv_parts,
        labor_cost=inv_labor,
        rate_override=locked_rate,
    )
    method_upper = str(raw_method or 'ONLINE').upper().strip()
    is_cash = method_upper in ('COD', 'CASH')
    entry_status = CommissionStatus.DUE if is_cash else CommissionStatus.DEDUCTED
    existing = CommissionLedger.objects.filter(payment=payment).first()
    if existing and existing.status in (CommissionStatus.SETTLED, CommissionStatus.WAIVED):
        entry_status = existing.status
    is_legacy = False
    if invoice:
        subtotal = round(float(invoice.laborCost or 0.0) + float(invoice.partsCost or 0.0) + float(invoice.tax or 0.0), 2)
        is_legacy = subtotal > 0 and float(invoice.totalAmount or 0.0) > subtotal + 0.5
        if is_legacy:
            gross = round(float(invoice.totalAmount or payment.amount or 0.0), 2)
            commission = round(float(invoice.platformFee if invoice.platformFee is not None else max(0.0, gross - subtotal)), 2)
            net_payout = round(max(0.0, gross - commission), 2)

    settled_amt = commission if entry_status in (CommissionStatus.SETTLED, CommissionStatus.WAIVED) else (float(existing.settledAmount) if existing else 0.0)
    entry, _ = CommissionLedger.objects.update_or_create(
        payment=payment,
        defaults={
            'booking': booking,
            'invoice': invoice,
            'electrician': booking.electrician,
            'customer': booking.customer,
            'grossAmount': gross,
            'commissionRate': rate,
            'commissionAmount': commission,
            'settledAmount': settled_amt,
            'netPayout': net_payout,
            'paymentMethod': method_upper,
            'isLegacy': is_legacy,
            'status': entry_status,
        },
    )
    sync_provider_due_and_suspension(booking.electrician, actor=booking.customer)
    return entry


def reverse_booking_commission(booking):
    if not booking:
        return 0
    count = CommissionLedger.objects.filter(booking=booking).exclude(
        status=CommissionStatus.REVERSED
    ).update(status=CommissionStatus.REVERSED, updatedAt=timezone.now())
    completed_payments = list(Payment.objects.filter(booking=booking, status=PaymentStatus.COMPLETED))
    for p in completed_payments:
        if p.method == 'SSLCOMMERZ':
            _refund_sslcommerz_transaction(p, remarks=f'Dispute refund for booking #{booking.bookingNumber}')
        p.status = PaymentStatus.REFUNDED
        p.save(update_fields=['status', 'metadata', 'updatedAt'])
    if booking.electrician:
        sync_provider_due_and_suspension(booking.electrician)
    return count

def _create_invoice_impl(request, bookingId):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only service providers can create invoices', code='FORBIDDEN', status_code=403)

    with transaction.atomic():
        booking = Booking.objects.select_for_update().filter(id=bookingId).first()
        if not booking:
            return api_error('Booking not found', code='NOT_FOUND', status_code=404)

        if booking.electrician_id != profile.id and getattr(request.user, 'role', '') != 'ADMIN':
            return api_error('Only the assigned service provider can create an invoice for this booking', code='FORBIDDEN', status_code=403)

        existing_invoice = Invoice.objects.filter(booking=booking).first()
        if (existing_invoice and existing_invoice.status == InvoiceStatus.PAID) or Payment.objects.filter(
            booking=booking, status=PaymentStatus.COMPLETED
        ).exists():
            return api_error('Payment has already been completed for this booking; invoice cannot be issued or modified.', code='ALREADY_PAID', status_code=400)

        if existing_invoice:
            return api_error(
                'Invoice has already been issued for this booking and is locked (read-only).',
                code='INVOICE_LOCKED',
                status_code=400,
            )

        data = request.data
        try:
            labor_cost = float(data.get('laborCost') or 0.0)
            parts_cost = float(data.get('partsCost') or 0.0)
            tax = float(data.get('tax') or 0.0)
        except (TypeError, ValueError):
            return api_error('Invalid numeric cost value in invoice payload.', code='INVALID_INPUT', status_code=400)

        if labor_cost < 0 or parts_cost < 0 or tax < 0:
            return api_error('Invoice costs cannot be negative.', code='INVALID_AMOUNT', status_code=400)
        if labor_cost > 50000 or parts_cost > 50000 or tax > 50000:
            return api_error('Invoice amounts cannot exceed ৳50,000 per line.', code='INVALID_AMOUNT', status_code=400)

        total_amount = round(labor_cost + parts_cost + tax, 2)
        _, platform_fee, _, locked_rate = calculate_commission_split(total_amount, parts_cost=parts_cost, labor_cost=labor_cost)

        items = data.get('items', [])
        if not isinstance(items, list):
            items = []

        invoice, created = Invoice.objects.update_or_create(
            booking=booking,
            defaults={
                'electrician': profile,
                'customer': booking.customer,
                'laborCost': labor_cost,
                'partsCost': parts_cost,
                'tax': tax,
                'platformFee': platform_fee,
                'commissionRate': locked_rate,
                'totalAmount': total_amount,
                'items': items,
                'notes': data.get('notes', '') or '',
                'status': InvoiceStatus.ISSUED,
            }
        )

        try:
            Notification.objects.create(
                user=booking.customer,
                title='Invoice Issued' if created else 'Invoice Updated',
                message=f'Specialist {profile.user.name} issued an itemized invoice of ৳{total_amount:.2f} for booking #{booking.bookingNumber}.',
                type='INVOICE',
                entityId=str(booking.id),
                entityType='BOOKING'
            )
        except Exception:
            pass

        return api_success(data=InvoiceSerializer(invoice).data, message='Invoice issued.', status_code=201 if created else 200)


def _get_invoice_by_booking_impl(request, bookingId):
    invoice = Invoice.objects.filter(booking_id=bookingId).select_related('customer', 'electrician__user').first()
    if not invoice:
        return api_error('Invoice not found for this booking', code='NOT_FOUND', status_code=404)

    profile = getattr(request.user, 'electricianProfile', None)
    is_customer = invoice.customer_id == request.user.id
    is_assigned = profile and invoice.electrician_id == profile.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_assigned or is_admin):
        return api_error('You do not have permission to view this invoice', code='FORBIDDEN', status_code=403)

    return api_success(data=InvoiceSerializer(invoice).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_invoice(request, bookingId):
    return _create_invoice_impl(request, bookingId)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def invoice_booking_dispatch(request, bookingId):
    if request.method == 'POST':
        return _create_invoice_impl(request, bookingId)
    return _get_invoice_by_booking_impl(request, bookingId)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_invoice_by_booking(request, bookingId):
    return _get_invoice_by_booking_impl(request, bookingId)

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def approve_invoice(request, id):
    invoice = Invoice.objects.select_for_update().filter(id=id).first()
    if not invoice:
        return api_error('Invoice not found', code='NOT_FOUND', status_code=404)

    is_customer = invoice.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_admin):
        return api_error('Only the customer or an administrator can approve this invoice', code='FORBIDDEN', status_code=403)

    invoice.status = InvoiceStatus.APPROVED
    invoice.approvedAt = timezone.now()
    invoice.save()

    if invoice.electrician and invoice.electrician.user_id and invoice.electrician.user_id != request.user.id:
        try:
            Notification.objects.create(
                user=invoice.electrician.user,
                title=f'Invoice Approved #{invoice.booking.bookingNumber}',
                message=f'{request.user.name} approved your invoice of ৳{invoice.totalAmount:.2f}.',
                type='INVOICE',
                entityId=str(invoice.booking_id),
                entityType='BOOKING',
            )
        except Exception:
            pass

    return api_success(data=InvoiceSerializer(invoice).data, message='Invoice approved.')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def process_payment(request):
    data = request.data
    booking_id = data.get('bookingId')
    booking = Booking.objects.select_for_update().filter(id=booking_id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_admin):
        return api_error('You do not have permission to process payments for this booking', code='FORBIDDEN', status_code=403)

    if not is_admin and booking.status != BookingStatus.COMPLETED:
        return api_error(
            'Payment is only available after the service provider completes the job.',
            code='JOB_NOT_COMPLETED',
            status_code=400,
        )

    if Payment.objects.filter(booking=booking, status=PaymentStatus.COMPLETED).exists():
        return api_error(
            'Payment has already been completed for this booking.',
            code='ALREADY_PAID',
            status_code=400,
        )

    # Ensure electrician is linked if open request quote was accepted
    if not booking.electrician and hasattr(booking, 'quotes'):
        accepted_quote = booking.quotes.filter(status='ACCEPTED').first()
        if accepted_quote and accepted_quote.electrician:
            booking.electrician = accepted_quote.electrician
            booking.save(update_fields=['electrician'])

    electrician = booking.electrician
    provider_user = electrician.user if electrician and hasattr(electrician, 'user') else None
    invoice = getattr(booking, 'invoice', None)
    if not invoice:
        return api_error(
            'Payment is only available after the service provider issues an invoice.',
            code='INVOICE_REQUIRED',
            status_code=400,
        )

    now = timezone.now()
    expected_amount = round(float(invoice.totalAmount or 0.0), 2)
    if expected_amount <= 0:
        return api_error(
            'Invoice total amount must be greater than ৳0.',
            code='INVALID_AMOUNT',
            status_code=400,
        )

    if 'amount' in data and data.get('amount') is not None and str(data.get('amount')).strip() != '':
        try:
            client_amount = round(float(data.get('amount')), 2)
        except (TypeError, ValueError):
            return api_error('Invalid payment amount.', code='INVALID_AMOUNT', status_code=400)
        if client_amount <= 0 or abs(client_amount - expected_amount) > 0.01:
            return api_error(
                'Submitted payment amount does not match the invoice total.',
                code='AMOUNT_MISMATCH',
                status_code=400,
            )

    raw_method = str(data.get('method', 'COD')).upper().strip()
    if raw_method not in ('CASH', 'COD'):
        return api_error(
            'Online payments must be verified through SSLCommerz gateway checkout.',
            code='PAYMENT_METHOD_NOT_ALLOWED',
            status_code=400,
        )

    if Payment.objects.filter(booking=booking, method__in=('CASH', 'COD'), status=PaymentStatus.PENDING).exists():
        return api_error(
            'A cash payment is already pending confirmation by your specialist.',
            code='CASH_PAYMENT_PENDING',
            status_code=400,
        )

    amount = expected_amount
    inv_parts = float(invoice.partsCost or 0.0) if invoice else 0.0
    inv_labor = float(invoice.laborCost) if (invoice and invoice.laborCost is not None) else None
    _, platform_fee, net_payout, commission_rate = calculate_commission_split(
        amount,
        parts_cost=inv_parts,
        labor_cost=inv_labor,
    )
    method_display = 'Cash'

    # Server always generates the cash reference ID (never trust client transactionId)
    rand_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=8))
    txn_id = f"TXN-COD-{rand_code}"

    metadata = {
        'provider': 'Cash',
        'notes': data.get('notes'),
        'submittedAt': now.isoformat(),
        'methodDisplay': method_display,
        'autoSettledToProvider': False,
        'payoutStatus': 'PENDING_CASH_CONFIRMATION',
        'grossAmount': amount,
        'commissionRate': commission_rate,
        'payoutAmount': net_payout,
        'platformFee': platform_fee,
        'commissionAmount': platform_fee,
        'providerName': provider_user.name if provider_user else None,
        'providerPhone': provider_user.phone if provider_user else None,
        'payoutDisbursedAt': None,
    }

    if not invoice.electrician and electrician:
        invoice.electrician = electrician
    if invoice.status == InvoiceStatus.ISSUED:
        invoice.status = InvoiceStatus.APPROVED
        invoice.approvedAt = invoice.approvedAt or now
    invoice.save()

    # Cash payment stays PENDING until the service provider explicitly acknowledges receipt
    payment = Payment.objects.create(
        booking=booking,
        invoice=invoice,
        customer=request.user,
        amount=amount,
        currency='BDT',
        method=raw_method,
        status=PaymentStatus.PENDING,
        transactionId=txn_id,
        metadata=metadata,
        acknowledgedAt=None,
        acknowledgedBy=None,
    )

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=booking.status,
        toStatus=booking.status,
        changedBy=request.user,
        reason=f'Customer submitted cash payment of ৳{amount:.2f} (pending provider acknowledgement, Ref: {txn_id})',
    )

    try:
        Notification.objects.create(
            user=booking.customer,
            title='Cash Payment Submitted (Pending Confirmation)',
            message=f'Your cash payment of ৳{amount:.2f} for booking #{booking.bookingNumber} is awaiting confirmation from {provider_user.name if provider_user else "your specialist"}.',
            type='PAYMENT',
            entityId=str(booking.id),
            entityType='BOOKING',
        )
        if provider_user:
            Notification.objects.create(
                user=provider_user,
                title='Confirm Cash Payment Receipt',
                message=f'{request.user.name} marked ৳{amount:.2f} Cash paid for job #{booking.bookingNumber}. Please acknowledge receipt to finalize the invoice.',
                type='PAYMENT',
                entityId=str(booking.id),
                entityType='BOOKING',
            )
    except Exception:
        pass

    return api_success(
        data={
            'payment': PaymentSerializer(payment).data,
            'invoice': InvoiceSerializer(invoice).data,
            'receipt': {
                'transactionId': txn_id,
                'bookingNumber': booking.bookingNumber,
                'amount': amount,
                'currency': 'BDT',
                'method': raw_method,
                'methodDisplay': method_display,
                'status': 'PENDING',
                'paidAt': None,
                'metadata': metadata,
                'providerPayout': {
                    'autoSettled': False,
                    'payoutStatus': 'PENDING_CASH_CONFIRMATION',
                    'payoutAmount': net_payout,
                    'platformFee': platform_fee,
                    'commissionAmount': platform_fee,
                    'providerName': provider_user.name if provider_user else None,
                    'providerPhone': provider_user.phone if provider_user else None,
                },
            },
        },
        message=f'Cash payment of ৳{amount:.2f} recorded. Awaiting specialist confirmation.',
        status_code=201,
    )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_earnings(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Service provider profile not found', code='FORBIDDEN', status_code=403)

    enforce_expired_due_grace_periods([profile], actor=request.user)
    profile.refresh_from_db()

    from django.db.models import Sum, Q
    all_entries = CommissionLedger.objects.filter(electrician=profile)
    active_entries = all_entries.exclude(status=CommissionStatus.REVERSED)

    bal_details = get_provider_online_balance_details(profile)
    withdrawn_total = bal_details['withdrawn_total']
    reserved_total = bal_details['reserved_total']
    pending_withdrawal_total = bal_details['pending_total']
    completed_withdrawal_count = bal_details['completed_count']
    netted_due_total = bal_details['netted_due_total']
    dispute_locked_amount = bal_details['dispute_held_amount']
    disputed_bookings = bal_details['disputed_bookings']

    if all_entries.exists():
        total_gross = round(float(active_entries.aggregate(sum=Sum('grossAmount'))['sum'] or 0.0), 2)
        deducted_commission = round(float(active_entries.filter(status=CommissionStatus.DEDUCTED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0), 2)
        settled_commission = round(
            float(active_entries.filter(status=CommissionStatus.SETTLED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0)
            + float(active_entries.filter(status=CommissionStatus.DUE).aggregate(sum=Sum('settledAmount'))['sum'] or 0.0),
            2,
        )
        waived_commission = round(float(active_entries.filter(status=CommissionStatus.WAIVED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0), 2)
        commission_paid = round(deducted_commission + settled_commission, 2)
        due_rows = list(active_entries.filter(status=CommissionStatus.DUE))
        commission_due = round(
            sum(max(0.0, float(r.commissionAmount or 0.0) - float(r.settledAmount or 0.0)) for r in due_rows),
            2,
        )
        total_commission = round(commission_paid + commission_due, 2)
        total_net = round(float(active_entries.aggregate(sum=Sum('netPayout'))['sum'] or 0.0), 2)
        total_balance = compute_provider_total_balance(active_entries, withdrawn_total=reserved_total)
        # Available/withdrawable balance reflects online net payouts minus withdrawals, auto-netted due, and open dispute holds
        online_entries = active_entries.exclude(paymentMethod__in=['COD', 'CASH'])
        online_net_earned = round(float(online_entries.aggregate(sum=Sum('netPayout'))['sum'] or 0.0), 2)
        available_balance = bal_details['withdrawable']
        cash_entries = active_entries.filter(
            Q(paymentMethod__in=['COD', 'CASH'])
            | Q(status__in=[CommissionStatus.DUE, CommissionStatus.SETTLED, CommissionStatus.WAIVED])
        )
        cash_gross_collected = round(float(cash_entries.aggregate(sum=Sum('grossAmount'))['sum'] or 0.0), 2)
        cash_net_earned = round(float(cash_entries.aggregate(sum=Sum('netPayout'))['sum'] or 0.0), 2)
        total_payouts_count = active_entries.count()
    else:
        deducted_commission = 0.0
        settled_commission = 0.0
        waived_commission = 0.0
        paid_invoices = Invoice.objects.filter(
            Q(electrician=profile) | Q(booking__electrician=profile),
            status=InvoiceStatus.PAID,
        ).distinct()
        completed_payments = Payment.objects.filter(
            booking__electrician=profile,
            status=PaymentStatus.COMPLETED,
        ).distinct()
        total_gross = round(
            float(
                paid_invoices.aggregate(sum=Sum('totalAmount'))['sum']
                or completed_payments.aggregate(sum=Sum('amount'))['sum']
                or 0.0
            ),
            2,
        )
        if paid_invoices.exists():
            total_commission = round(
                float(sum(
                    calculate_commission_split(
                        inv.totalAmount,
                        parts_cost=float(inv.partsCost or 0.0),
                        labor_cost=float(inv.laborCost) if inv.laborCost is not None else None,
                    )[1]
                    for inv in paid_invoices
                )),
                2,
            )
        else:
            total_commission = round(
                float(sum(
                    calculate_commission_split(
                        p.amount,
                        parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
                    )[1]
                    for p in completed_payments
                )),
                2,
            )
        cash_payments = completed_payments.filter(method__in=['COD', 'CASH'])
        commission_due = round(
            float(sum(
                calculate_commission_split(
                    p.amount,
                    parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
                )[1]
                for p in cash_payments
            )),
            2,
        )
        online_payments = completed_payments.exclude(method__in=['COD', 'CASH'])
        online_net_earned = round(
            float(sum(
                calculate_commission_split(
                    p.amount,
                    parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
                )[2]
                for p in online_payments
            )),
            2,
        )
        available_balance = bal_details['withdrawable']
        cash_gross = round(float(sum(float(p.amount or 0.0) for p in cash_payments)), 2)
        cash_gross_collected = cash_gross
        cash_net_earned = round(
            float(sum(
                calculate_commission_split(
                    p.amount,
                    parts_cost=float(getattr(getattr(p, 'invoice', None), 'partsCost', 0.0) or 0.0),
                )[2]
                for p in cash_payments
            )),
            2,
        )
        total_net = round(online_net_earned + cash_net_earned, 2)
        total_balance = round(max(0.0, online_net_earned + cash_gross - reserved_total), 2)
        deducted_commission = round(max(0.0, total_commission - commission_due), 2)
        commission_paid = deducted_commission
        total_payouts_count = max(paid_invoices.count(), completed_payments.count())

    net_wallet_balance = round(max(0.0, cash_net_earned + online_net_earned - reserved_total - netted_due_total), 2)
    cash_ledger_qs = all_entries.filter(
        Q(status__in=[CommissionStatus.DUE, CommissionStatus.SETTLED, CommissionStatus.WAIVED])
        | Q(paymentMethod__in=['COD', 'CASH'])
    ).select_related('booking', 'customer').order_by('-createdAt')
    all_ledger_qs = all_entries.select_related('booking', 'customer').order_by('-createdAt')
    withdrawal_qs = WithdrawalRequest.objects.filter(electrician=profile).order_by('-createdAt')
    sync_provider_due_and_suspension(profile, actor=request.user)
    profile.refresh_from_db()
    suspend_limit = get_suspend_limit()
    warn_limit = get_warn_limit()
    grace_hours = get_grace_hours()
    min_withdrawal = get_min_withdrawal_amount()
    daily_max = get_daily_max_withdrawal_amount()
    daily_used_today = get_provider_today_withdrawal_total(profile)
    daily_remaining = round(max(0.0, daily_max - daily_used_today), 2) if daily_max > 0 else available_balance
    block_pending = get_block_multiple_pending_withdrawals()
    pending_req = WithdrawalRequest.objects.filter(
        electrician=profile,
        status=WithdrawalStatus.PENDING,
    ).order_by('-createdAt').first()
    has_pending_withdrawal = bool(pending_req)
    is_suspended = bool(profile.isSuspended)
    is_kyc_verified = bool(getattr(profile, 'verificationStatus', '') == 'APPROVED')
    due_grace_deadline = profile.dueGraceDeadline.isoformat() if profile.dueGraceDeadline else None
    grace_active = bool(not is_suspended and profile.dueGraceDeadline is not None and commission_due >= suspend_limit)
    meets_min = available_balance >= min_withdrawal if min_withdrawal > 0 else available_balance > 0
    blocked_by_pending = bool(block_pending and has_pending_withdrawal)
    can_withdraw = bool(
        is_kyc_verified
        and (not is_suspended)
        and (not blocked_by_pending)
        and (daily_remaining > 0 or daily_max <= 0)
        and meets_min
    )
    if is_suspended:
        withdraw_blocked_reason = 'SUSPENDED'
    elif not is_kyc_verified:
        withdraw_blocked_reason = 'KYC_REQUIRED'
    elif blocked_by_pending:
        withdraw_blocked_reason = 'PENDING_WITHDRAWAL_EXISTS'
    elif daily_max > 0 and daily_remaining <= 0:
        withdraw_blocked_reason = 'DAILY_LIMIT_REACHED'
    elif dispute_locked_amount > 0 and not meets_min:
        withdraw_blocked_reason = 'DISPUTE_HOLD'
    elif not meets_min:
        withdraw_blocked_reason = 'BELOW_MINIMUM' if min_withdrawal > 0 else 'NO_WITHDRAWABLE_BALANCE'
    else:
        withdraw_blocked_reason = None

    return api_success(data={
        'totalBalance': total_balance,
        'netWalletBalance': net_wallet_balance,
        'totalNet': total_net,
        'totalEarnings': total_net,
        'totalGross': total_gross,
        'platformFee': total_commission,
        'totalCommission': total_commission,
        'onlineCommission': deducted_commission,
        'commissionPaid': commission_paid,
        'deductedCommission': deducted_commission,
        'paidCommission': settled_commission,
        'settledCommission': settled_commission,
        'waivedCommission': waived_commission,
        'commissionDue': commission_due,
        'commissionRate': get_commission_rate(),
        'commissionDueLimit': suspend_limit,
        'commissionDueSuspendLimit': suspend_limit,
        'commissionDueWarnLimit': warn_limit,
        'dueGraceHours': grace_hours,
        'dueGraceDeadline': due_grace_deadline,
        'graceActive': grace_active,
        'isSuspended': is_suspended,
        'suspendedAt': profile.suspendedAt.isoformat() if profile.suspendedAt else None,
        'suspendedReason': profile.suspendedReason,
        'minSettleToReactivate': compute_min_to_reactivate(commission_due, suspend_limit),
        'minPayToReactivate': compute_min_to_reactivate(commission_due, suspend_limit),
        'canPayFromTotalBalance': bool(commission_due > 0 and total_balance >= commission_due),
        'walletShortfall': round(max(0.0, commission_due - total_balance), 2),
        'availableBalance': available_balance,
        'withdrawableBalance': available_balance,
        'onlineNetEarned': online_net_earned,
        'cashNetEarned': cash_net_earned,
        'cashGrossCollected': cash_gross_collected,
        'withdrawnTotal': withdrawn_total,
        'completedWithdrawalCount': completed_withdrawal_count,
        'pendingWithdrawalTotal': pending_withdrawal_total,
        'nettedDueTotal': netted_due_total,
        'disputeLockedAmount': dispute_locked_amount,
        'disputedBookingNumbers': disputed_bookings,
        'isKycVerified': is_kyc_verified,
        'verificationStatus': getattr(profile, 'verificationStatus', 'PENDING'),
        'withdrawalReviewThreshold': get_withdrawal_review_threshold(),
        'minWithdrawalAmount': min_withdrawal,
        'dailyMaxWithdrawalAmount': daily_max,
        'dailyWithdrawnToday': daily_used_today,
        'dailyRemainingWithdrawal': daily_remaining,
        'hasPendingWithdrawal': has_pending_withdrawal,
        'blockMultiplePendingWithdrawals': block_pending,
        'pendingWithdrawalRef': pending_req.referenceCode if pending_req else None,
        'canWithdraw': can_withdraw,
        'withdrawBlockedReason': withdraw_blocked_reason,
        'completedPayouts': total_payouts_count,
        'completedJobs': total_payouts_count,
        'totalPayouts': total_payouts_count,
        'cashLedgerEntries': CommissionLedgerSerializer(cash_ledger_qs, many=True).data,
        'ledgerEntries': CommissionLedgerSerializer(all_ledger_qs, many=True).data,
        'withdrawalHistory': WithdrawalRequestSerializer(withdrawal_qs, many=True).data,
    })


def _settle_due_entries_fifo(due_entries, target_amount, method, ref_code, now=None, deduct_from_wallet=False):
    now = now or timezone.now()
    remaining_to_apply = round(float(target_amount or 0.0), 2)
    touched_entries = []
    for entry in due_entries:
        if remaining_to_apply <= 0.009:
            break
        row_rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        if row_rem <= 0:
            continue
        applied = round(min(row_rem, remaining_to_apply), 2)
        entry.settledAmount = round(float(entry.settledAmount or 0.0) + applied, 2)
        if deduct_from_wallet:
            entry.walletSettledAmount = round(float(getattr(entry, 'walletSettledAmount', 0.0) or 0.0) + applied, 2)
        entry.settlementMethod = method
        entry.settlementRef = ref_code
        new_rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        if new_rem <= 0.01:
            entry.settledAmount = float(entry.commissionAmount)
            entry.status = CommissionStatus.SETTLED
            entry.settledAt = now
        entry.save(update_fields=['settledAmount', 'walletSettledAmount', 'settlementMethod', 'settlementRef', 'status', 'settledAt', 'updatedAt'])
        touched_entries.append(entry)
        remaining_to_apply = round(remaining_to_apply - applied, 2)
    return touched_entries


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def settle_provider_commission(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only service providers can pay commission due', code='FORBIDDEN', status_code=403)

    if not _sandbox_allowed() and getattr(request.user, 'role', '') != 'ADMIN':
        return api_error(
            'Sandbox due payment is disabled in this environment.',
            code='SANDBOX_DISABLED',
            status_code=403,
        )

    ledger_id = request.data.get('ledgerId')
    raw_amount = request.data.get('amount')
    method = str(request.data.get('method') or 'BKASH_SANDBOX').upper().strip()
    raw_mobile = str(request.data.get('mobileAccount') or '').strip()
    raw_card_last4 = ''.join(ch for ch in str(request.data.get('cardLast4') or '') if ch.isdigit())[-4:]
    raw_card_brand = str(request.data.get('cardBrand') or '').strip()[:24]
    mobile_digits = ''.join(ch for ch in raw_mobile if ch.isdigit())[:15]
    allowed_methods = {
        'WALLET_BALANCE': 'Total Balance',
        'BKASH_SANDBOX': 'bKash (Personal)',
        'NAGAD_SANDBOX': 'Nagad (Personal)',
        'ROCKET_SANDBOX': 'Rocket (Personal)',
        'SSLCOMMERZ_SANDBOX': 'SSLCommerz Online (Sandbox)',
        'CARD_SANDBOX': 'Card (Sandbox)',
        'ADMIN_MANUAL': 'Admin Manual',
    }
    if method not in allowed_methods:
        method = 'BKASH_SANDBOX'
    method_label = allowed_methods[method]
    if method in ('BKASH_SANDBOX', 'NAGAD_SANDBOX', 'ROCKET_SANDBOX') and raw_mobile:
        if len(mobile_digits) < 10 or len(mobile_digits) > 15:
            return api_error('Enter a valid personal mobile banking number (10-15 digits).', code='INVALID_MOBILE_ACCOUNT', status_code=400)
        brand_name = method_label.split(' ')[0]
        method_label = f'{brand_name} (Personal ••••{mobile_digits[-4:]})'
    elif method == 'CARD_SANDBOX' and (raw_card_brand or raw_card_last4):
        card_tag = f'{raw_card_brand or "Card"} ••••{raw_card_last4}' if raw_card_last4 else raw_card_brand
        method_label = f'Card ({card_tag})'

    due_qs = CommissionLedger.objects.select_for_update().select_related('booking').filter(
        electrician=profile,
        status=CommissionStatus.DUE,
    ).order_by('createdAt')

    if ledger_id:
        due_qs = due_qs.filter(id=ledger_id)

    due_entries = list(due_qs)
    if not due_entries:
        return api_error('No outstanding cash commission due found.', code='NO_DUE_BALANCE', status_code=400)

    total_available_due = round(
        sum(max(0.0, float(e.commissionAmount or 0.0) - float(e.settledAmount or 0.0)) for e in due_entries),
        2,
    )
    if total_available_due <= 0:
        return api_error('No remaining commission due balance.', code='NO_DUE_BALANCE', status_code=400)

    if raw_amount is not None and str(raw_amount).strip() != '':
        try:
            target_amount = round(float(raw_amount), 2)
        except (TypeError, ValueError):
            return api_error('Enter a valid payment amount.', code='INVALID_AMOUNT', status_code=400)
        if target_amount <= 0:
            return api_error('Payment amount must be greater than ৳0.', code='INVALID_AMOUNT', status_code=400)
        if target_amount > total_available_due + 0.01:
            return api_error(
                f'Payment amount (৳{target_amount:.2f}) exceeds total due balance (৳{total_available_due:.2f}).',
                code='EXCEEDS_DUE_BALANCE',
                status_code=400,
            )
    else:
        target_amount = total_available_due

    reserved_total = get_provider_reserved_withdrawal_total(profile)
    all_active_before = CommissionLedger.objects.filter(electrician=profile).exclude(status=CommissionStatus.REVERSED)
    current_total_balance = compute_provider_total_balance(all_active_before, withdrawn_total=reserved_total)
    if method == 'WALLET_BALANCE' and target_amount > current_total_balance + 0.01:
        return api_error(
            f'Your Total Balance (৳{current_total_balance:,.2f}) is less than ৳{target_amount:,.2f}. Please pay via personal Mobile Banking (bKash / Nagad / Rocket).',
            code='INSUFFICIENT_BALANCE',
            status_code=400,
        )

    now = timezone.now()
    ref_code = f"PAY-DUE-{uuid.uuid4().hex[:8].upper()}"
    touched_entries = _settle_due_entries_fifo(
        due_entries,
        target_amount,
        method=method,
        ref_code=ref_code,
        now=now,
        deduct_from_wallet=(method == 'WALLET_BALANCE'),
    )

    sync_res = sync_provider_due_and_suspension(profile, actor=request.user)
    remaining_total = sync_res['commissionDue']
    active_after = CommissionLedger.objects.filter(electrician=profile).exclude(status=CommissionStatus.REVERSED)
    updated_total_balance = compute_provider_total_balance(active_after, withdrawn_total=reserved_total)

    try:
        from accounts.models import Notification
        source_text = (
            f'from Total Balance'
            if method == 'WALLET_BALANCE'
            else f'via {method_label}'
        )
        Notification.objects.create(
            user=request.user,
            title='Commission Due Paid',
            message=f'Paid ৳{target_amount:,.0f} {source_text} (Ref: {ref_code}). Remaining cash due: ৳{remaining_total:,.0f}.',
            type='PAYMENT',
            entityType='CommissionLedger',
            entityId=str(touched_entries[0].id) if touched_entries else None,
        )
    except Exception:
        pass

    return api_success(
        data={
            'paidAmount': target_amount,
            'settledAmount': target_amount,
            'remainingTotalDue': remaining_total,
            'totalBalance': updated_total_balance,
            'source': 'TOTAL_BALANCE' if method == 'WALLET_BALANCE' else ('CARD_OR_ONLINE' if method in ('CARD_SANDBOX', 'SSLCOMMERZ_SANDBOX') else 'PERSONAL_MOBILE_BANKING'),
            'isSuspended': sync_res['isSuspended'],
            'dueGraceDeadline': sync_res['dueGraceDeadline'],
            'reactivated': sync_res['transition'] == 'REACTIVATED',
            'graceCleared': sync_res['transition'] == 'GRACE_CLEARED',
            'paymentMethod': method_label,
            'paymentRef': ref_code,
            'settlementRef': ref_code,
            'settledEntries': CommissionLedgerSerializer(touched_entries, many=True).data,
        },
        message=f'Paid ৳{target_amount:,.0f} commission due via {method_label}.',
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def withdraw_online_balance(request):
    from electricians.models import ElectricianProfile
    import re

    profile_ref = getattr(request.user, 'electricianProfile', None)
    if not profile_ref:
        return api_error('Only service providers can withdraw balance', code='FORBIDDEN', status_code=403)

    profile = ElectricianProfile.objects.select_for_update().select_related('user').filter(id=profile_ref.id).first()
    if not profile:
        return api_error('Service provider profile not found', code='FORBIDDEN', status_code=403)

    enforce_expired_due_grace_periods([profile], actor=request.user)
    profile.refresh_from_db()

    if profile.isSuspended:
        due_amt = get_provider_due_balance(profile)
        min_pay = compute_min_to_reactivate(due_amt, get_suspend_limit())
        return api_error(
            f'Your account is suspended due to unpaid commission (৳{due_amt:,.0f}). Pay at least ৳{min_pay:,.0f} to reactivate and unlock withdrawals.',
            code='PROVIDER_SUSPENDED',
            status_code=403,
        )

    if getattr(profile, 'verificationStatus', '') != 'APPROVED':
        return api_error(
            'Complete KYC verification before withdrawing earnings.',
            code='KYC_NOT_VERIFIED',
            status_code=403,
        )

    if get_block_multiple_pending_withdrawals():
        pending_existing = WithdrawalRequest.objects.filter(
            electrician=profile,
            status=WithdrawalStatus.PENDING,
        ).order_by('-createdAt').first()
        if pending_existing:
            return api_error(
                f'You already have a pending withdrawal request (#{pending_existing.referenceCode} for ৳{pending_existing.amount:,.0f}). Wait for admin approval or rejection before submitting a new request.',
                code='PENDING_WITHDRAWAL_EXISTS',
                status_code=400,
            )

    method = str(request.data.get('method') or '').upper().strip()
    if method not in (WithdrawalMethod.BKASH, WithdrawalMethod.NAGAD, WithdrawalMethod.ROCKET):
        return api_error(
            'Select a valid Mobile Banking method (bKash, Nagad, or Rocket).',
            code='INVALID_WITHDRAWAL_METHOD',
            status_code=400,
        )

    raw_account = str(request.data.get('mobileAccount') or request.data.get('accountNumber') or '').strip()
    digits = ''.join(ch for ch in raw_account if ch.isdigit())
    if digits.startswith('880') and len(digits) == 13:
        digits = f'0{digits[3:]}'
    if not re.match(r'^01[3-9]\d{8}$', digits):
        return api_error(
            'Enter a valid 11-digit Bangladesh Mobile Banking number (e.g. 017XXXXXXXX).',
            code='INVALID_MOBILE_ACCOUNT',
            status_code=400,
        )

    bal_details = get_provider_online_balance_details(profile)
    online_net = bal_details['online_net']
    withdrawn_before = bal_details['withdrawn_total']
    reserved_before = bal_details['reserved_total']
    completed_count_before = bal_details['completed_count']
    pending_before = bal_details['pending_total']
    netted_due_before = bal_details['netted_due_total']
    dispute_held = bal_details['dispute_held_amount']
    disputed_bookings = bal_details['disputed_bookings']
    withdrawable = bal_details['withdrawable']
    min_amount = get_min_withdrawal_amount()
    daily_max = get_daily_max_withdrawal_amount()
    today_used = get_provider_today_withdrawal_total(profile)
    daily_remaining = round(max(0.0, daily_max - today_used), 2) if daily_max > 0 else withdrawable
    raw_amount = request.data.get('amount')
    auto_net_due = str(request.data.get('autoNetDue', '')).lower() in ('true', '1', 'yes')

    if raw_amount is None or str(raw_amount).strip() == '':
        target_gross = withdrawable
    else:
        try:
            target_gross = round(float(raw_amount), 2)
        except (TypeError, ValueError):
            return api_error('Enter a valid withdrawal amount.', code='INVALID_AMOUNT', status_code=400)

    if target_gross <= 0:
        return api_error(
            'Enter a withdrawal amount greater than ৳0.',
            code='INVALID_AMOUNT' if min_amount <= 0 else 'BELOW_MINIMUM_WITHDRAWAL',
            status_code=400,
        )
    if min_amount > 0 and target_gross < min_amount:
        return api_error(
            f'Minimum withdrawal amount is ৳{min_amount:,.0f}.',
            code='BELOW_MINIMUM_WITHDRAWAL',
            status_code=400,
        )

    if target_gross > withdrawable + 0.01:
        if dispute_held > 0:
            bookings_str = ', '.join(f'#{bn}' for bn in disputed_bookings[:3])
            return api_error(
                f'৳{dispute_held:,.0f} is temporarily held due to an open dispute ({bookings_str}). Available to withdraw: ৳{withdrawable:,.0f}.',
                code='DISPUTE_HOLD',
                status_code=400,
            )
        return api_error(
            f'Withdrawal amount (৳{target_gross:,.0f}) exceeds your withdrawable online balance (৳{withdrawable:,.0f}). Cash collected directly from customers cannot be withdrawn.',
            code='INSUFFICIENT_WITHDRAWABLE_BALANCE',
            status_code=400,
        )

    target_gross = min(target_gross, withdrawable)
    ref_code = f'WD-{uuid.uuid4().hex[:8].upper()}'
    due_amt = get_provider_due_balance(profile)
    due_to_settle = 0.0
    if auto_net_due and due_amt > 0:
        due_to_settle = round(min(due_amt, target_gross), 2)
        payout_amount = round(target_gross - due_to_settle, 2)
        if payout_amount <= 0 or (min_amount > 0 and payout_amount < min_amount):
            return api_error(
                (
                    f'After auto-settling ৳{due_to_settle:,.0f} commission due, remaining payout (৳{payout_amount:,.0f}) must be at least ৳{min_amount:,.0f}.'
                    if min_amount > 0
                    else f'After auto-settling ৳{due_to_settle:,.0f} commission due, remaining payout must be greater than ৳0.'
                ),
                code='BELOW_MINIMUM_WITHDRAWAL' if min_amount > 0 else 'INVALID_AMOUNT',
                status_code=400,
            )
    else:
        payout_amount = target_gross

    if daily_max > 0 and today_used + payout_amount > daily_max + 0.01:
        return api_error(
            (
                f'Daily online withdrawal limit of ৳{daily_max:,.0f} reached (৳{today_used:,.0f} used/pending today). Please try again tomorrow.'
                if daily_remaining <= 0
                else f'Daily online withdrawal limit is ৳{daily_max:,.0f} (pending + paid today). You can withdraw up to ৳{daily_remaining:,.0f} more today.'
            ),
            code='DAILY_WITHDRAWAL_LIMIT_EXCEEDED',
            status_code=400,
        )

    if due_to_settle > 0:
        due_entries = list(
            CommissionLedger.objects.select_for_update().select_related('booking').filter(
                electrician=profile,
                status=CommissionStatus.DUE,
            ).order_by('createdAt')
        )
        _settle_due_entries_fifo(
            due_entries,
            due_to_settle,
            method='WITHDRAWAL_NETTING',
            ref_code=ref_code,
            deduct_from_wallet=True,
        )
        sync_provider_due_and_suspension(profile, actor=request.user)

    target_amount = payout_amount
    review_threshold = get_withdrawal_review_threshold()
    needs_admin_review = (review_threshold <= 0) or (target_amount > review_threshold)
    withdrawal = WithdrawalRequest.objects.create(
        referenceCode=ref_code,
        electrician=profile,
        amount=target_amount,
        nettedDueAmount=due_to_settle,
        method=method,
        accountNumber=digits,
        status=WithdrawalStatus.PENDING if needs_admin_review else WithdrawalStatus.COMPLETED,
    )

    reserved_after = round(reserved_before + target_amount, 2)
    withdrawn_after = withdrawn_before if needs_admin_review else round(withdrawn_before + target_amount, 2)
    pending_after = round(pending_before + target_amount, 2) if needs_admin_review else pending_before
    completed_count_after = completed_count_before if needs_admin_review else completed_count_before + 1
    netted_after = round(netted_due_before + due_to_settle, 2)
    remaining_withdrawable = round(max(0.0, online_net - reserved_after - netted_after - dispute_held), 2)
    active_entries = CommissionLedger.objects.filter(electrician=profile).exclude(status=CommissionStatus.REVERSED)
    updated_total_balance = compute_provider_total_balance(active_entries, withdrawn_total=reserved_after)
    remaining_due = get_provider_due_balance(profile)
    method_label = withdrawal.get_method_display()

    try:
        due_note = f' (plus ৳{due_to_settle:,.0f} commission due auto-settled)' if due_to_settle > 0 else ''
        Notification.objects.create(
            user=request.user,
            title=(
                f'Withdrawal Pending Admin Review via {method_label}'
                if needs_admin_review
                else f'Withdrawal Successful via {method_label}'
            ),
            message=(
                (
                    f'৳{target_amount:,.0f} withdrawal request via {method_label} (••••{digits[-4:]}) (Ref: {ref_code}){due_note} is pending admin approval.'
                    if review_threshold <= 0
                    else f'৳{target_amount:,.0f} withdrawal request via {method_label} (••••{digits[-4:]}) (Ref: {ref_code}){due_note} exceeds ৳{review_threshold:,.0f} and is pending admin approval.'
                )
                if needs_admin_review
                else f'৳{target_amount:,.0f} withdrawn to {method_label} (••••{digits[-4:]}) (Ref: {ref_code}){due_note}. Remaining online balance: ৳{remaining_withdrawable:,.0f}.'
            ),
            type='PAYMENT',
            entityType='WithdrawalRequest',
            entityId=str(withdrawal.id),
        )
        if needs_admin_review:
            from accounts.models import User
            for admin_user in User.objects.filter(role='ADMIN', is_active=True):
                Notification.objects.create(
                    user=admin_user,
                    title=f'Withdrawal Approval Needed ({ref_code})',
                    message=(
                        f'{request.user.name} requested ৳{target_amount:,.0f} payout via {method_label} '
                        f'(••••{digits[-4:]}){due_note}. Review and approve with Payout TrxID.'
                    ),
                    type='PAYMENT',
                    entityType='WithdrawalRequest',
                    entityId=str(withdrawal.id),
                )
        AuditLog.objects.create(
            user=request.user,
            action='PROVIDER_ONLINE_WITHDRAWAL',
            entityType='WithdrawalRequest',
            entityId=str(withdrawal.id),
            details={
                'referenceCode': ref_code,
                'amount': target_amount,
                'nettedDueAmount': due_to_settle,
                'method': method,
                'status': withdrawal.status,
                'maskedAccount': f'••••{digits[-4:]}',
                'remainingWithdrawableBalance': remaining_withdrawable,
            },
        )
    except Exception:
        pass

    return api_success(
        data={
            'withdrawal': WithdrawalRequestSerializer(withdrawal).data,
            'withdrawableBalance': remaining_withdrawable,
            'availableBalance': remaining_withdrawable,
            'totalBalance': updated_total_balance,
            'withdrawnTotal': withdrawn_after,
            'completedWithdrawalCount': completed_count_after,
            'pendingWithdrawalTotal': pending_after,
            'nettedDueAmount': due_to_settle,
            'remainingDue': remaining_due,
            'needsAdminReview': needs_admin_review,
        },
        message=(
            f'Withdrawal request of ৳{target_amount:,.0f} via {method_label} submitted for admin approval.'
            if needs_admin_review
            else f'Withdrew ৳{target_amount:,.0f} via {method_label} (••••{digits[-4:]}).'
        ),
        status_code=201,
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_provider_withdrawals(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only service providers can view withdrawals', code='FORBIDDEN', status_code=403)
    enforce_expired_due_grace_periods([profile], actor=request.user)
    profile.refresh_from_db()
    bal_details = get_provider_online_balance_details(profile)
    rows = WithdrawalRequest.objects.filter(electrician=profile).order_by('-createdAt')
    daily_max = get_daily_max_withdrawal_amount()
    daily_used_today = get_provider_today_withdrawal_total(profile)
    daily_remaining = round(max(0.0, daily_max - daily_used_today), 2) if daily_max > 0 else bal_details['withdrawable']
    pending_req = rows.filter(status=WithdrawalStatus.PENDING).first()
    return api_success(data={
        'withdrawableBalance': bal_details['withdrawable'],
        'onlineNetEarned': bal_details['online_net'],
        'withdrawnTotal': bal_details['withdrawn_total'],
        'completedWithdrawalCount': bal_details['completed_count'],
        'pendingWithdrawalTotal': bal_details['pending_total'],
        'minWithdrawalAmount': get_min_withdrawal_amount(),
        'dailyMaxWithdrawalAmount': daily_max,
        'dailyWithdrawnToday': daily_used_today,
        'dailyRemainingWithdrawal': daily_remaining,
        'hasPendingWithdrawal': bool(pending_req),
        'blockMultiplePendingWithdrawals': get_block_multiple_pending_withdrawals(),
        'pendingWithdrawalRef': pending_req.referenceCode if pending_req else None,
        'isSuspended': bool(profile.isSuspended),
        'withdrawals': WithdrawalRequestSerializer(rows, many=True).data,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def acknowledge_payment(request, id):
    payment = Payment.objects.select_for_update().select_related('booking', 'booking__electrician', 'booking__electrician__user', 'booking__customer').filter(id=id).first()
    if not payment:
        return api_error('Payment not found', code='NOT_FOUND', status_code=404)

    booking = payment.booking
    is_assigned_electrician = bool(booking.electrician and booking.electrician.user_id == request.user.id)
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_assigned_electrician or is_admin):
        return api_error('Only the assigned service provider can acknowledge payment receipt', code='FORBIDDEN', status_code=403)

    is_cash_pending = payment.status == PaymentStatus.PENDING and str(payment.method or '').upper() in ('CASH', 'COD')
    if payment.status != PaymentStatus.COMPLETED and not is_cash_pending:
        return api_error('Only completed or pending cash payments can be acknowledged', code='INVALID_STATUS', status_code=400)

    if payment.status == PaymentStatus.COMPLETED and payment.acknowledgedAt:
        return api_success(data=PaymentSerializer(payment).data, message='Payment receipt already acknowledged.')

    now = timezone.now()
    if is_cash_pending:
        invoice = payment.invoice or getattr(booking, 'invoice', None)
        meta = dict(payment.metadata or {})
        meta['payoutStatus'] = 'CASH_ON_SITE'
        meta['confirmedAt'] = now.isoformat()
        payment.status = PaymentStatus.COMPLETED
        payment.metadata = meta
        payment.acknowledgedAt = now
        payment.acknowledgedBy = request.user
        payment.save()

        if invoice:
            if not invoice.electrician and booking.electrician:
                invoice.electrician = booking.electrician
            invoice.status = InvoiceStatus.PAID
            invoice.approvedAt = invoice.approvedAt or now
            invoice.save()

        record_commission_entry(booking, invoice, payment, payment.method)
    else:
        payment.acknowledgedAt = now
        payment.acknowledgedBy = request.user
        payment.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=booking.status,
        toStatus=booking.status,
        changedBy=request.user,
        reason=f'Payment of ৳{payment.amount:.2f} acknowledged by {request.user.name}'
    )

    try:
        Notification.objects.create(
            user=booking.customer,
            title='Payment Acknowledged',
            message=f'{request.user.name} acknowledged receipt of your ৳{payment.amount:.2f} payment for booking #{booking.bookingNumber}.',
            type='PAYMENT',
            entityId=str(booking.id),
            entityType='BOOKING'
        )
    except Exception:
        pass

    return api_success(data=PaymentSerializer(payment).data, message='Payment receipt acknowledged.')


def _finalize_sslcommerz_payment(payment, card_type='', bank_tran_id='', val_id=''):
    """Idempotently settle a PENDING SSLCommerz payment, update invoice, and notify both parties."""
    booking = payment.booking
    invoice = payment.invoice or getattr(booking, 'invoice', None)
    if not booking.electrician and hasattr(booking, 'quotes'):
        accepted_quote = booking.quotes.filter(status='ACCEPTED').first()
        if accepted_quote and accepted_quote.electrician:
            booking.electrician = accepted_quote.electrician
            booking.save(update_fields=['electrician'])

    electrician = booking.electrician
    provider_user = electrician.user if electrician and hasattr(electrician, 'user') else None
    now = timezone.now()

    if payment.status == PaymentStatus.COMPLETED:
        return payment

    inv_parts = float(invoice.partsCost or 0.0) if invoice else 0.0
    inv_labor = float(invoice.laborCost) if (invoice and invoice.laborCost is not None) else None
    amount, platform_fee, net_payout, commission_rate = calculate_commission_split(
        payment.amount,
        parts_cost=inv_parts,
        labor_cost=inv_labor,
    )
    channel_label = card_type.strip() if card_type else 'SSLCommerz Gateway'
    method_display = f'SSLCommerz ({channel_label})' if card_type else 'SSLCommerz Gateway'

    if invoice:
        if not invoice.electrician and electrician:
            invoice.electrician = electrician
        invoice.status = InvoiceStatus.PAID
        invoice.approvedAt = invoice.approvedAt or now
        invoice.save()

    metadata = dict(payment.metadata or {})
    metadata.update({
        'provider': 'SSLCommerz',
        'channel': channel_label,
        'valId': val_id or metadata.get('valId'),
        'bankTranId': bank_tran_id or metadata.get('bankTranId'),
        'settledAt': now.isoformat(),
        'paidAt': now.isoformat(),
        'methodDisplay': method_display,
        'autoSettledToProvider': provider_user is not None,
        'autoPaidToProvider': provider_user is not None,
        'payoutStatus': 'SENT' if provider_user else 'PENDING',
        'payoutAmount': net_payout,
        'platformFee': platform_fee,
        'commissionAmount': platform_fee,
        'providerName': provider_user.name if provider_user else None,
        'providerPhone': provider_user.phone if provider_user else None,
        'payoutDisbursedAt': now.isoformat() if provider_user else None,
    })

    payment.status = PaymentStatus.COMPLETED
    payment.metadata = metadata
    if provider_user:
        payment.acknowledgedAt = now
        payment.acknowledgedBy = provider_user
    payment.save()
    record_commission_entry(booking, invoice, payment, payment.method)

    original_status = booking.status
    if booking.status not in [BookingStatus.COMPLETED, BookingStatus.CANCELLED]:
        booking.status = BookingStatus.COMPLETED
        booking.save()

    BookingStatusHistory.objects.create(
        booking=booking,
        fromStatus=original_status,
        toStatus=booking.status,
        changedBy=booking.customer,
        reason=f'Paid ৳{amount:.2f} via {method_display} (TrxID: {payment.transactionId})'
    )

    try:
        Notification.objects.create(
            user=booking.customer,
            title='Payment Confirmed (SSLCommerz)',
            message=f'Your SSLCommerz payment of ৳{amount:.2f} ({method_display}) for booking #{booking.bookingNumber} succeeded. TrxID: {payment.transactionId}.',
            type='PAYMENT',
            entityId=str(booking.id),
            entityType='BOOKING',
        )
        if provider_user:
            Notification.objects.create(
                user=provider_user,
                title='SSLCommerz Payout Processed',
                message=f'৳{net_payout:.2f} (from ৳{amount:.2f} via {method_display}) has been processed for job #{booking.bookingNumber}. TrxID: {payment.transactionId}.',
                type='PAYMENT',
                entityId=str(booking.id),
                entityType='BOOKING',
            )
    except Exception:
        pass

    return payment


def _sandbox_allowed():
    if getattr(settings, 'SSLCOMMERZ_IS_LIVE', False):
        return False
    return bool(getattr(settings, 'DEBUG', False) or getattr(settings, 'ALLOW_SANDBOX_PAYMENTS', False))


def _sslcommerz_api_base():
    return (
        'https://securepay.sslcommerz.com'
        if getattr(settings, 'SSLCOMMERZ_IS_LIVE', False)
        else 'https://sandbox.sslcommerz.com'
    )


def _resolve_sslcommerz_browser_origin(request):
    """Extract a trusted browser origin (e.g. LAN/Vite HTTPS origin) from Origin/Referer headers."""
    if not request:
        return ''
    candidates = [
        request.META.get('HTTP_ORIGIN', ''),
        request.META.get('HTTP_REFERER', ''),
    ]
    allowed_hosts = {str(h).strip().lower() for h in getattr(settings, 'ALLOWED_HOSTS', []) if str(h).strip()}
    cors_origins = {str(o).strip().rstrip('/').lower() for o in getattr(settings, 'CORS_ALLOWED_ORIGINS', []) if str(o).strip()}
    frontend_url = getattr(settings, 'FRONTEND_URL', '').strip().rstrip('/')
    if frontend_url:
        cors_origins.add(frontend_url.lower())

    for raw in candidates:
        raw_str = str(raw or '').strip()
        if not raw_str:
            continue
        parsed = urllib.parse.urlparse(raw_str)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc:
            continue
        origin = f'{parsed.scheme}://{parsed.netloc}'.rstrip('/')
        hostname = (parsed.hostname or '').lower()
        if (
            origin.lower() in cors_origins
            or hostname in allowed_hosts
            or '*' in allowed_hosts
            or getattr(settings, 'CORS_ALLOW_ALL_ORIGINS', False)
        ):
            return origin
    return ''


def _build_sslcommerz_callback_url(request, path):
    normalized_path = path if str(path).startswith('/') else f'/{path}'
    public_base = getattr(settings, 'PUBLIC_BASE_URL', '').strip().rstrip('/')
    if public_base:
        return f'{public_base}{normalized_path}'

    browser_origin = _resolve_sslcommerz_browser_origin(request)
    if browser_origin:
        return f'{browser_origin}{normalized_path}'

    try:
        req_host = (request.get_host() or '').split(':')[0].lower()
    except Exception:
        req_host = ''
    frontend_url = getattr(settings, 'FRONTEND_URL', '').strip().rstrip('/')
    if req_host in ('127.0.0.1', 'localhost') and frontend_url:
        fe_host = (urllib.parse.urlparse(frontend_url).hostname or '').lower()
        if fe_host and fe_host not in ('127.0.0.1', 'localhost'):
            return f'{frontend_url}{normalized_path}'

    return request.build_absolute_uri(normalized_path)


def _resolve_sslcommerz_frontend_url(request, payment=None):
    public_base = getattr(settings, 'PUBLIC_BASE_URL', '').strip().rstrip('/')
    configured_frontend = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173').strip().rstrip('/')
    if public_base:
        return configured_frontend
    meta_origin = ''
    if payment is not None and isinstance(getattr(payment, 'metadata', None), dict):
        meta_origin = str(payment.metadata.get('frontendUrl') or '').strip().rstrip('/')
    return meta_origin or _resolve_sslcommerz_browser_origin(request) or configured_frontend


def _sandbox_signature(tran_id, amount):
    msg = f'{tran_id}:{float(amount):.2f}'.encode('utf-8')
    return hmac.new(settings.SECRET_KEY.encode('utf-8'), msg, hashlib.sha256).hexdigest()


def _verify_sandbox_signature(tran_id, amount, sig):
    if not sig or not tran_id:
        return False
    expected = _sandbox_signature(tran_id, amount)
    return hmac.compare_digest(str(sig).strip(), expected)


def _verify_sslcommerz_ipn_hash(params, store_passwd):
    """Verify SSLCommerz verify_sign/verify_key MD5 signature on IPN callbacks."""
    verify_sign = str(params.get('verify_sign') or '').strip()
    verify_key = str(params.get('verify_key') or '').strip()
    if not (verify_sign and verify_key and store_passwd):
        return False
    keys = [k.strip() for k in verify_key.split(',') if k.strip()]
    if not keys:
        return False
    hash_params = {k: str(params.get(k) or '') for k in keys}
    hash_params['store_passwd'] = hashlib.md5(store_passwd.encode('utf-8')).hexdigest()
    query_str = '&'.join(f'{k}={hash_params[k]}' for k in sorted(hash_params.keys()))
    expected_hash = hashlib.md5(query_str.encode('utf-8')).hexdigest()
    return hmac.compare_digest(verify_sign.lower(), expected_hash.lower())


def _validate_sslcommerz_remote_detail(val_id, expected_amount, tran_id='', expected_currency='BDT'):
    """Validate an SSLCommerz transaction against the official Validation API.

    Returns (is_valid: bool, payload: dict, risk_level: int).
    """
    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')
    if not (store_id and store_passwd and val_id):
        return False, {}, 0
    base = _sslcommerz_api_base()
    query = urllib.parse.urlencode({
        'val_id': val_id,
        'store_id': store_id,
        'store_passwd': store_passwd,
        'format': 'json',
    })
    try:
        with urllib.request.urlopen(f'{base}/validator/api/validationserverAPI.php?{query}', timeout=12) as resp:
            payload = json.loads(resp.read().decode('utf-8'))
        status = str(payload.get('status', '')).upper()
        paid_amount = float(payload.get('amount') or 0)
        resp_tran = str(payload.get('tran_id') or '').strip()
        resp_currency = str(payload.get('currency') or payload.get('currency_type') or '').upper().strip()
        try:
            risk_level = int(payload.get('risk_level') or 0)
        except (TypeError, ValueError):
            risk_level = 0

        if tran_id and resp_tran and resp_tran != tran_id:
            return False, payload, risk_level
        if expected_currency and resp_currency and resp_currency != expected_currency.upper():
            return False, payload, risk_level
        is_valid = status in ('VALID', 'VALIDATED') and abs(paid_amount - float(expected_amount)) <= 1.0
        return is_valid, payload, risk_level
    except Exception:
        return False, {}, 0


def _validate_sslcommerz_remote(val_id, expected_amount, tran_id='', expected_currency='BDT'):
    """Validate an SSLCommerz transaction against the official Validation API; returns False if invalid or risky."""
    is_valid, _, risk_level = _validate_sslcommerz_remote_detail(
        val_id, expected_amount, tran_id=tran_id, expected_currency=expected_currency
    )
    return bool(is_valid and risk_level == 0)


def _query_sslcommerz_transaction(tran_id):
    """Query SSLCommerz Merchant Transaction Status API by tran_id."""
    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')
    if not (store_id and store_passwd and tran_id):
        return {'found': False, 'reason': 'SSLCommerz credentials or tran_id not configured'}
    base = _sslcommerz_api_base()
    query = urllib.parse.urlencode({
        'tran_id': tran_id,
        'store_id': store_id,
        'store_passwd': store_passwd,
        'format': 'json',
    })
    with urllib.request.urlopen(f'{base}/validator/api/merchantTransIDvalidationAPI.php?{query}', timeout=12) as resp:
        payload = json.loads(resp.read().decode('utf-8'))

    elements = payload.get('element') or []
    chosen = None
    if isinstance(elements, list) and elements:
        for el in elements:
            if str(el.get('status', '')).upper() in ('VALID', 'VALIDATED'):
                chosen = el
                break
        if chosen is None:
            chosen = elements[0]
    elif isinstance(payload, dict) and payload.get('status'):
        chosen = payload

    if not chosen:
        return {'found': False, 'apiConnect': payload.get('APIConnect'), 'raw': payload}

    try:
        risk_level = int(chosen.get('risk_level') or 0)
    except (TypeError, ValueError):
        risk_level = 0
    return {
        'found': True,
        'apiConnect': payload.get('APIConnect'),
        'status': str(chosen.get('status', '')).upper(),
        'valId': str(chosen.get('val_id') or '').strip(),
        'bankTranId': str(chosen.get('bank_tran_id') or '').strip(),
        'cardType': str(chosen.get('card_type') or '').strip(),
        'amount': float(chosen.get('amount') or 0),
        'currency': str(chosen.get('currency') or chosen.get('currency_type') or 'BDT').upper(),
        'riskLevel': risk_level,
        'riskTitle': str(chosen.get('risk_title') or '').strip(),
        'raw': payload,
    }


def _refund_sslcommerz_transaction(payment, refund_amount=None, remarks='Dispute refund'):
    """Initiate a refund via SSLCommerz Bank Refund API if credentials and bank_tran_id exist."""
    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')
    metadata = dict(payment.metadata or {})
    bank_tran_id = str(metadata.get('bankTranId') or '').strip()
    if not (store_id and store_passwd and bank_tran_id):
        return {'attempted': False, 'reason': 'Missing SSLCommerz credentials or bankTranId'}

    target_amount = round(float(refund_amount if refund_amount is not None else payment.amount), 2)
    if target_amount <= 0:
        return {'attempted': False, 'reason': 'Invalid refund amount'}

    refe_id = f'VFRFD-{uuid.uuid4().hex[:10].upper()}'
    base = _sslcommerz_api_base()
    query = urllib.parse.urlencode({
        'refund_amount': f'{target_amount:.2f}',
        'refund_remarks': (remarks or 'VoltFix dispute refund')[:255],
        'bank_tran_id': bank_tran_id,
        'store_id': store_id,
        'store_passwd': store_passwd,
        'refe_id': refe_id,
        'format': 'json',
    })
    try:
        with urllib.request.urlopen(f'{base}/validator/api/merchantTransIDvalidationAPI.php?{query}', timeout=12) as resp:
            payload = json.loads(resp.read().decode('utf-8'))
        status = str(payload.get('status', '')).lower()
        metadata.update({
            'refundAttemptedAt': timezone.now().isoformat(),
            'refundRefId': payload.get('refund_ref_id') or refe_id,
            'refundGatewayStatus': payload.get('status'),
            'refundAmount': target_amount,
            'refundRemarks': remarks,
        })
        if status not in ('success', 'processing'):
            metadata['refundErrorReason'] = payload.get('errorReason') or payload.get('failedreason') or 'Refund request rejected by SSLCommerz'
        payment.metadata = metadata
        return {
            'attempted': True,
            'success': status in ('success', 'processing'),
            'refundRefId': metadata.get('refundRefId'),
            'gatewayStatus': payload.get('status'),
            'raw': payload,
        }
    except Exception as exc:
        metadata['refundAttemptedAt'] = timezone.now().isoformat()
        metadata['refundErrorReason'] = str(exc)
        payment.metadata = metadata
        return {'attempted': True, 'success': False, 'reason': str(exc)}


def _hold_sslcommerz_risk_payment(payment, payload, card_type='', bank_tran_id='', val_id=''):
    """Hold a risk_level >= 1 SSLCommerz payment for admin review without marking invoice PAID."""
    now = timezone.now()
    metadata = dict(payment.metadata or {})
    metadata.update({
        'provider': 'SSLCommerz',
        'channel': card_type.strip() or str(payload.get('card_type') or 'SSLCommerz Gateway'),
        'valId': val_id or metadata.get('valId'),
        'bankTranId': bank_tran_id or str(payload.get('bank_tran_id') or '') or metadata.get('bankTranId'),
        'riskLevel': int(payload.get('risk_level') or 1),
        'riskTitle': str(payload.get('risk_title') or 'Flagged for manual risk verification'),
        'heldForReview': True,
        'heldAt': now.isoformat(),
    })
    payment.metadata = metadata
    payment.save(update_fields=['metadata', 'updatedAt'])
    try:
        from accounts.models import User
        for admin_user in User.objects.filter(role='ADMIN', is_active=True):
            Notification.objects.create(
                user=admin_user,
                title='SSLCommerz Payment Held (Risk Review)',
                message=(
                    f'Transaction {payment.transactionId} (৳{payment.amount:.2f}) for booking '
                    f'#{payment.booking.bookingNumber} was flagged risk_level={metadata["riskLevel"]} '
                    f'({metadata["riskTitle"]}) and held for verification.'
                ),
                type='PAYMENT',
                entityId=str(payment.booking_id),
                entityType='BOOKING',
            )
    except Exception:
        pass
    return payment


def _sslcommerz_param(request, key):
    return (request.POST.get(key) or request.GET.get(key) or '').strip()


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def sslcommerz_init(request):
    """Initialize an SSLCommerz session (real Sandbox/Live API if configured, else built-in sandbox checkout)."""
    booking_id = request.data.get('bookingId')
    booking = Booking.objects.select_for_update().filter(id=booking_id).first()
    if not booking:
        return api_error('Booking not found', code='NOT_FOUND', status_code=404)

    is_customer = booking.customer_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_admin):
        return api_error('You do not have permission to pay for this booking', code='FORBIDDEN', status_code=403)

    if not is_admin and booking.status != BookingStatus.COMPLETED:
        return api_error('Payment is only available after the service provider completes the job.', code='JOB_NOT_COMPLETED', status_code=400)

    if Payment.objects.filter(booking=booking, status=PaymentStatus.COMPLETED).exists():
        return api_error('Payment has already been completed for this booking.', code='ALREADY_PAID', status_code=400)

    invoice = getattr(booking, 'invoice', None)
    if not invoice:
        return api_error('Payment is only available after the service provider issues an invoice.', code='INVOICE_REQUIRED', status_code=400)

    amount = round(float(invoice.totalAmount), 2)
    if amount <= 0:
        return api_error('Zero-amount invoices should be settled directly without a payment gateway redirect.', code='INVALID_AMOUNT', status_code=400)

    tran_id = f"VFSSL-{uuid.uuid4().hex[:12].upper()}"
    browser_origin = _resolve_sslcommerz_browser_origin(request)
    init_metadata = {'gateway': 'SSLCommerz', 'initiatedAt': timezone.now().isoformat()}
    if browser_origin:
        init_metadata['frontendUrl'] = browser_origin
    payment = Payment.objects.create(
        booking=booking,
        invoice=invoice,
        customer=request.user,
        amount=amount,
        currency='BDT',
        method='SSLCOMMERZ',
        status=PaymentStatus.PENDING,
        transactionId=tran_id,
        metadata=init_metadata,
    )

    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')
    if store_id and store_passwd:
        is_live = getattr(settings, 'SSLCOMMERZ_IS_LIVE', False)
        api_url = f'{_sslcommerz_api_base()}/gwprocess/v4/api.php'
        post_data = urllib.parse.urlencode({
            'store_id': store_id,
            'store_passwd': store_passwd,
            'store_name': getattr(settings, 'SSLCOMMERZ_STORE_NAME', 'VoltFix'),
            'total_amount': f'{amount:.2f}',
            'currency': 'BDT',
            'tran_id': tran_id,
            'success_url': _build_sslcommerz_callback_url(request, '/api/payments/sslcommerz/success'),
            'fail_url': _build_sslcommerz_callback_url(request, '/api/payments/sslcommerz/fail'),
            'cancel_url': _build_sslcommerz_callback_url(request, '/api/payments/sslcommerz/cancel'),
            'ipn_url': _build_sslcommerz_callback_url(request, '/api/payments/sslcommerz/ipn'),
            'shipping_method': 'NO',
            'product_name': f'VoltFix Service #{booking.bookingNumber}',
            'product_category': 'Household Service',
            'product_profile': 'non-physical-goods',
            'cus_name': booking.customer.name or 'VoltFix Customer',
            'cus_email': booking.customer.email or 'customer@voltfix.com',
            'cus_add1': booking.addressStreet or 'Dhaka',
            'cus_city': booking.addressCity or 'Dhaka',
            'cus_country': 'Bangladesh',
            'cus_phone': booking.customerPhone or booking.customer.phone or '+8801700000000',
        }).encode('utf-8')
        try:
            req = urllib.request.Request(api_url, data=post_data, method='POST')
            with urllib.request.urlopen(req, timeout=15) as resp:
                ssl_res = json.loads(resp.read().decode('utf-8'))
            gateway_url = ssl_res.get('GatewayPageURL')
            if ssl_res.get('status') == 'SUCCESS' and gateway_url:
                meta = dict(payment.metadata or {})
                if ssl_res.get('sessionkey'):
                    meta['sessionKey'] = ssl_res.get('sessionkey')
                meta['mode'] = 'LIVE' if is_live else 'SANDBOX'
                payment.metadata = meta
                payment.save(update_fields=['metadata', 'updatedAt'])
                return api_success(data={
                    'gatewayUrl': gateway_url,
                    'tranId': tran_id,
                    'mode': 'LIVE' if is_live else 'SANDBOX',
                })
            return api_error(
                ssl_res.get('failedreason') or 'Failed to initiate SSLCommerz session.',
                code='GATEWAY_ERROR',
                status_code=502,
            )
        except Exception as exc:
            return api_error(f'Unable to reach SSLCommerz gateway: {exc}', code='GATEWAY_UNREACHABLE', status_code=502)

    if not _sandbox_allowed():
        return api_error(
            'Payment gateway credentials are not configured and sandbox mode is disabled.',
            code='SANDBOX_DISABLED',
            status_code=404,
        )

    # Built-in SSLCommerz Hosted Sandbox Simulator fallback when DEBUG or ALLOW_SANDBOX_PAYMENTS is enabled
    return api_success(data={
        'gatewayUrl': f'/api/payments/sslcommerz/sandbox-checkout?tran_id={tran_id}',
        'tranId': tran_id,
        'mode': 'LOCAL_SANDBOX',
    })


@csrf_exempt
@api_view(['GET'])
@permission_classes([AllowAny])
def sslcommerz_sandbox_checkout(request):
    """Built-in interactive SSLCommerz Sandbox Checkout page — active ONLY when DEBUG or ALLOW_SANDBOX_PAYMENTS."""
    if not _sandbox_allowed():
        return HttpResponse('Not Found', status=404)

    tran_id = request.GET.get('tran_id', '').strip()
    payment = Payment.objects.select_related('booking', 'booking__electrician__user', 'customer').filter(transactionId=tran_id).first()
    if not payment:
        return HttpResponse('<h3>Invalid or expired SSLCommerz transaction.</h3>', status=404)

    sandbox_sig = _sandbox_signature(tran_id, payment.amount)
    booking = payment.booking
    provider_name = booking.electrician.user.name if booking.electrician and booking.electrician.user else 'VoltFix Specialist'
    html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SSLCommerz Sandbox Checkout — VoltFix</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; box-sizing: border-box; }}
    .card {{ width: 100%; max-width: 440px; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 18px 40px -16px rgba(15, 23, 42, 0.2); overflow: hidden; }}
    .header {{ background: #0f172a; color: #ffffff; padding: 18px 22px; display: flex; align-items: center; justify-content: space-between; }}
    .brand {{ font-weight: 800; font-size: 16px; letter-spacing: -0.02em; }}
    .brand span {{ color: #38bdf8; }}
    .badge {{ background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; }}
    .body {{ padding: 22px; }}
    .summary {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 16px; }}
    .row {{ display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px; color: #475569; }}
    .row:last-child {{ margin-bottom: 0; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-weight: 700; font-size: 15px; color: #0f172a; }}
    .tab-input {{ display: none; }}
    .tab-bar {{ display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-bottom: 14px; background: #f8fafc; }}
    .tab-label {{ text-align: center; padding: 10px 8px; font-size: 12px; font-weight: 700; color: #64748b; cursor: pointer; }}
    #tab-mobile:checked ~ .tab-bar label[for="tab-mobile"],
    #tab-card:checked ~ .tab-bar label[for="tab-card"] {{ background: #ffffff; color: #0284c7; box-shadow: inset 0 -2px 0 #0284c7; }}
    .panel {{ display: none; margin-bottom: 16px; }}
    #tab-mobile:checked ~ .panel-mobile {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }}
    #tab-card:checked ~ .panel-card {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }}
    .ch-opt input {{ display: none; }}
    .ch-card {{ display: block; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 8px; text-align: center; font-size: 12px; font-weight: 700; color: #334155; background: #f8fafc; cursor: pointer; }}
    .ch-opt input:checked + .ch-card {{ border-color: #0284c7; background: #e0f2fe; color: #0369a1; box-shadow: 0 0 0 2px rgba(2,132,199,0.2); }}
    .actions {{ display: flex; flex-direction: column; gap: 10px; }}
    button {{ width: 100%; padding: 11px 16px; border-radius: 10px; font-weight: 700; font-size: 13px; border: none; cursor: pointer; }}
    .btn-success {{ background: #10b981; color: #ffffff; }}
    .btn-fail {{ background: #fee2e2; color: #b91c1c; }}
    .btn-cancel {{ background: #f1f5f9; color: #475569; }}
    .meta {{ margin-top: 14px; font-size: 11px; color: #64748b; text-align: center; }}
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="brand">SSL<span>COMMERZ</span></div>
      <div class="badge">SANDBOX GATEWAY</div>
    </div>
    <div class="body">
      <div class="summary">
        <div class="row"><span>Merchant</span><span>VoltFix</span></div>
        <div class="row"><span>Booking</span><span>#{escape(booking.bookingNumber)} ({escape(provider_name)})</span></div>
        <div class="row"><span>Transaction ID</span><span>{escape(tran_id)}</span></div>
        <div class="row"><span>Payable Amount</span><span>&#2547;{payment.amount:.2f} BDT</span></div>
      </div>

      <form method="post" action="/api/payments/sslcommerz/success">
        <input type="hidden" name="tran_id" value="{escape(tran_id)}" />
        <input type="hidden" name="val_id" value="SANDBOX-{escape(tran_id)}" />
        <input type="hidden" name="sandbox_sig" value="{escape(sandbox_sig)}" />
        <input class="tab-input" type="radio" id="tab-mobile" name="channel_group" checked />
        <input class="tab-input" type="radio" id="tab-card" name="channel_group" />
        <div class="tab-bar">
          <label class="tab-label" for="tab-mobile">Mobile Banking</label>
          <label class="tab-label" for="tab-card">Cards &amp; Net</label>
        </div>
        <div class="panel panel-mobile">
          <label class="ch-opt"><input type="radio" name="card_type" value="bKash" checked /><span class="ch-card" style="color:#db2777;">bKash</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="Nagad" /><span class="ch-card" style="color:#ea580c;">Nagad</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="Rocket" /><span class="ch-card" style="color:#7e22ce;">Rocket</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="Upay" /><span class="ch-card" style="color:#d97706;">Upay</span></label>
        </div>
        <div class="panel panel-card">
          <label class="ch-opt"><input type="radio" name="card_type" value="VISA-City Bank" /><span class="ch-card" style="color:#1d4ed8;">VISA</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="MASTER-BRAC Bank" /><span class="ch-card" style="color:#dc2626;">Mastercard</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="AMEX" /><span class="ch-card" style="color:#0e7490;">AMEX</span></label>
          <label class="ch-opt"><input type="radio" name="card_type" value="IBBL Net Banking" /><span class="ch-card" style="color:#047857;">Net Banking</span></label>
        </div>
        <div class="actions">
          <button type="submit" class="btn-success">Pay &#2547;{payment.amount:.2f} Now (Confirm)</button>
        </div>
      </form>

      <div class="actions" style="margin-top: 10px;">
        <form method="post" action="/api/payments/sslcommerz/fail">
          <input type="hidden" name="tran_id" value="{escape(tran_id)}" />
          <button type="submit" class="btn-fail">Simulate Failed Payment</button>
        </form>
        <form method="post" action="/api/payments/sslcommerz/cancel">
          <input type="hidden" name="tran_id" value="{escape(tran_id)}" />
          <button type="submit" class="btn-cancel">Cancel &amp; Return to VoltFix</button>
        </form>
      </div>

      <p class="meta">256-Bit SSL Encrypted Sandbox Checkout Simulator</p>
    </div>
  </div>
</body>
</html>"""
    return HttpResponse(html, content_type='text/html')


@csrf_exempt
@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
@transaction.atomic
def sslcommerz_success(request):
    tran_id = _sslcommerz_param(request, 'tran_id')
    val_id = _sslcommerz_param(request, 'val_id')
    card_type = _sslcommerz_param(request, 'card_type')
    bank_tran_id = _sslcommerz_param(request, 'bank_tran_id')
    sandbox_sig = _sslcommerz_param(request, 'sandbox_sig')

    payment = Payment.objects.select_for_update().select_related('booking', 'invoice', 'booking__electrician__user', 'booking__customer').filter(transactionId=tran_id).first()
    frontend_url = _resolve_sslcommerz_frontend_url(request, payment)
    if not payment:
        return HttpResponseRedirect(f'{frontend_url}/dashboard?paymentStatus=failed')

    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')

    if store_id and store_passwd:
        is_valid, payload, risk_level = _validate_sslcommerz_remote_detail(
            val_id, payment.amount, tran_id=tran_id, expected_currency=payment.currency or 'BDT'
        )
        if is_valid and risk_level >= 1:
            _hold_sslcommerz_risk_payment(payment, payload, card_type=card_type, bank_tran_id=bank_tran_id, val_id=val_id)
            return HttpResponseRedirect(
                f'{frontend_url}/bookings/{payment.booking_id}?paymentStatus=pending&review=risk&tranId={urllib.parse.quote(tran_id)}'
            )
    elif _sandbox_allowed():
        is_valid = _verify_sandbox_signature(tran_id, payment.amount, sandbox_sig)
    else:
        is_valid = False

    if not is_valid:
        if payment.status == PaymentStatus.PENDING:
            payment.status = PaymentStatus.FAILED
            payment.save(update_fields=['status', 'updatedAt'])
        return HttpResponseRedirect(f'{frontend_url}/bookings/{payment.booking_id}?paymentStatus=failed')

    _finalize_sslcommerz_payment(payment, card_type=card_type, bank_tran_id=bank_tran_id, val_id=val_id)
    return HttpResponseRedirect(f'{frontend_url}/bookings/{payment.booking_id}?paymentStatus=success&tranId={urllib.parse.quote(tran_id)}')


@csrf_exempt
@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
@transaction.atomic
def sslcommerz_fail(request):
    tran_id = _sslcommerz_param(request, 'tran_id')
    payment = Payment.objects.select_for_update().filter(transactionId=tran_id).first()
    frontend_url = _resolve_sslcommerz_frontend_url(request, payment)
    if not payment:
        return HttpResponseRedirect(f'{frontend_url}/dashboard?paymentStatus=failed')

    if payment.status == PaymentStatus.PENDING:
        payment.status = PaymentStatus.FAILED
        payment.save(update_fields=['status', 'updatedAt'])
    return HttpResponseRedirect(f'{frontend_url}/bookings/{payment.booking_id}?paymentStatus=failed')


@csrf_exempt
@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
@transaction.atomic
def sslcommerz_cancel(request):
    tran_id = _sslcommerz_param(request, 'tran_id')
    payment = Payment.objects.select_for_update().filter(transactionId=tran_id).first()
    frontend_url = _resolve_sslcommerz_frontend_url(request, payment)
    if not payment:
        return HttpResponseRedirect(f'{frontend_url}/dashboard?paymentStatus=cancelled')

    if payment.status == PaymentStatus.PENDING:
        payment.status = PaymentStatus.FAILED
        payment.save(update_fields=['status', 'updatedAt'])
    return HttpResponseRedirect(f'{frontend_url}/bookings/{payment.booking_id}?paymentStatus=cancelled')


@csrf_exempt
@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def sslcommerz_ipn(request):
    tran_id = _sslcommerz_param(request, 'tran_id')
    val_id = _sslcommerz_param(request, 'val_id')
    status = _sslcommerz_param(request, 'status').upper()
    card_type = _sslcommerz_param(request, 'card_type')
    bank_tran_id = _sslcommerz_param(request, 'bank_tran_id')
    req_store_id = _sslcommerz_param(request, 'store_id')

    store_id = getattr(settings, 'SSLCOMMERZ_STORE_ID', '')
    store_passwd = getattr(settings, 'SSLCOMMERZ_STORE_PASSWD', '')
    if not (store_id and store_passwd):
        return api_error('SSLCommerz credentials not configured for IPN.', code='SANDBOX_DISABLED', status_code=400)
    if req_store_id and req_store_id != store_id:
        return api_error('Invalid SSLCommerz store_id in IPN.', code='INVALID_SIGNATURE', status_code=400)

    params_dict = request.POST.dict() if hasattr(request.POST, 'dict') else dict(request.data)
    if not _verify_sslcommerz_ipn_hash(params_dict, store_passwd):
        return api_error('Invalid SSLCommerz IPN signature.', code='INVALID_SIGNATURE', status_code=400)

    payment = Payment.objects.select_for_update().select_related('booking', 'invoice', 'booking__electrician__user', 'booking__customer').filter(transactionId=tran_id).first()
    if not payment:
        return api_error('Transaction not found', code='NOT_FOUND', status_code=404)

    if status in ('VALID', 'VALIDATED'):
        is_valid, payload, risk_level = _validate_sslcommerz_remote_detail(
            val_id, payment.amount, tran_id=tran_id, expected_currency=payment.currency or 'BDT'
        )
        if is_valid:
            if risk_level >= 1:
                _hold_sslcommerz_risk_payment(payment, payload, card_type=card_type, bank_tran_id=bank_tran_id, val_id=val_id)
                return api_success(message='IPN verified; payment held for risk review.')
            _finalize_sslcommerz_payment(payment, card_type=card_type, bank_tran_id=bank_tran_id, val_id=val_id)
            return api_success(message='IPN verified and payment settled.')

    if payment.status == PaymentStatus.PENDING and status in ('FAILED', 'CANCELLED', 'UNATTEMPTED', 'EXPIRED'):
        payment.status = PaymentStatus.FAILED
        payment.save(update_fields=['status', 'updatedAt'])
    return api_success(message='IPN recorded.')


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def sslcommerz_query_status(request, id):
    """Query SSLCommerz transaction status and reconcile PENDING payments."""
    payment = Payment.objects.select_for_update().select_related('booking', 'invoice', 'booking__electrician__user', 'booking__customer').filter(id=id).first()
    if not payment:
        return api_error('Payment not found', code='NOT_FOUND', status_code=404)

    is_customer = payment.customer_id == request.user.id or payment.booking.customer_id == request.user.id
    is_provider = payment.booking.electrician and payment.booking.electrician.user_id == request.user.id
    is_admin = getattr(request.user, 'role', '') == 'ADMIN'
    if not (is_customer or is_provider or is_admin):
        return api_error('You do not have permission to inspect this payment', code='FORBIDDEN', status_code=403)

    if not payment.transactionId or payment.method != 'SSLCOMMERZ':
        return api_success(data={'payment': PaymentSerializer(payment).data, 'gateway': None})

    try:
        gw = _query_sslcommerz_transaction(payment.transactionId)
    except Exception as exc:
        return api_error(f'Failed to query SSLCommerz status: {exc}', code='GATEWAY_UNREACHABLE', status_code=502)

    if (
        gw.get('found')
        and gw.get('status') in ('VALID', 'VALIDATED')
        and abs(float(gw.get('amount') or 0) - float(payment.amount)) <= 1.0
        and payment.status == PaymentStatus.PENDING
    ):
        if int(gw.get('riskLevel') or 0) >= 1:
            _hold_sslcommerz_risk_payment(
                payment,
                {'risk_level': gw.get('riskLevel'), 'risk_title': gw.get('riskTitle'), 'card_type': gw.get('cardType'), 'bank_tran_id': gw.get('bankTranId')},
                card_type=gw.get('cardType', ''),
                bank_tran_id=gw.get('bankTranId', ''),
                val_id=gw.get('valId', ''),
            )
        else:
            _finalize_sslcommerz_payment(
                payment,
                card_type=gw.get('cardType', ''),
                bank_tran_id=gw.get('bankTranId', ''),
                val_id=gw.get('valId', ''),
            )

    return api_success(data={'payment': PaymentSerializer(payment).data, 'gateway': gw})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def sslcommerz_refund_payment(request, id):
    """Admin-only gateway refund trigger for an SSLCommerz payment."""
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    payment = Payment.objects.select_for_update().select_related('booking', 'booking__electrician').filter(id=id).first()
    if not payment:
        return api_error('Payment not found', code='NOT_FOUND', status_code=404)
    if payment.method != 'SSLCOMMERZ':
        return api_error('Gateway refund is only applicable to SSLCommerz payments.', code='INVALID_METHOD', status_code=400)
    if payment.status == PaymentStatus.REFUNDED:
        return api_error('Payment has already been refunded.', code='ALREADY_REFUNDED', status_code=400)

    remarks = str(request.data.get('remarks') or 'Admin refund').strip()
    raw_amount = request.data.get('amount')
    refund_res = _refund_sslcommerz_transaction(payment, refund_amount=raw_amount, remarks=remarks)
    if refund_res.get('attempted') and not refund_res.get('success'):
        payment.save(update_fields=['metadata', 'updatedAt'])
        return api_error(
            refund_res.get('reason') or 'SSLCommerz refund failed.',
            code='GATEWAY_ERROR',
            status_code=502,
            data={'refund': refund_res},
        )

    payment.status = PaymentStatus.REFUNDED
    payment.save(update_fields=['status', 'metadata', 'updatedAt'])
    reverse_booking_commission(payment.booking)
    return api_success(
        data={'payment': PaymentSerializer(payment).data, 'refund': refund_res},
        message='SSLCommerz refund processed.',
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_commissions_view(request):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from datetime import timedelta, timezone as dt_timezone
    from django.db.models import Sum
    from electricians.models import ElectricianProfile
    enforce_expired_due_grace_periods()

    entries = CommissionLedger.objects.select_related('booking', 'electrician__user', 'customer').order_by('-createdAt')
    active = entries.exclude(status=CommissionStatus.REVERSED)

    bd_tz = dt_timezone(timedelta(hours=6))
    now_bd = timezone.now().astimezone(bd_tz)
    month_start = now_bd.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    deducted_commission = round(
        float(active.filter(status=CommissionStatus.DEDUCTED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0),
        2,
    )
    settled_full = float(active.filter(status=CommissionStatus.SETTLED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0)
    settled_partial = float(active.filter(status=CommissionStatus.DUE).aggregate(sum=Sum('settledAmount'))['sum'] or 0.0)
    settled_commission = round(settled_full + settled_partial, 2)
    total_commission = round(deducted_commission + settled_commission, 2)

    due_rows = list(active.filter(status=CommissionStatus.DUE))
    due_commission = round(
        sum(max(0.0, float(r.commissionAmount or 0.0) - float(r.settledAmount or 0.0)) for r in due_rows),
        2,
    )

    this_month_deducted = float(
        active.filter(status=CommissionStatus.DEDUCTED, createdAt__gte=month_start).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0
    )
    this_month_settled = 0.0
    for r in active.filter(status__in=[CommissionStatus.SETTLED, CommissionStatus.DUE]):
        ts = r.settledAt or r.createdAt
        if ts and ts >= month_start:
            this_month_settled += float(r.commissionAmount if r.status == CommissionStatus.SETTLED else (r.settledAmount or 0.0))
    this_month_commission = round(this_month_deducted + this_month_settled, 2)

    reversed_commission = round(
        float(entries.filter(status=CommissionStatus.REVERSED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0),
        2,
    )
    waived_commission = round(
        float(entries.filter(status=CommissionStatus.WAIVED).aggregate(sum=Sum('commissionAmount'))['sum'] or 0.0),
        2,
    )
    legacy_entries = [r for r in active if r.isLegacy and r.status in (CommissionStatus.DEDUCTED, CommissionStatus.SETTLED)]
    legacy_commission_earned = round(sum(float(r.commissionAmount or 0.0) for r in legacy_entries), 2)
    serialized_entries = CommissionLedgerSerializer(entries, many=True).data

    # Per-provider due summary, 24h grace accounts, & suspended providers list
    provider_due_map = {}
    for row in due_rows:
        prof = row.electrician
        pid = str(prof.id)
        rem = max(0.0, float(row.commissionAmount or 0.0) - float(row.settledAmount or 0.0))
        if pid not in provider_due_map:
            provider_due_map[pid] = {
                'profileId': pid,
                'userId': str(prof.user_id),
                'providerName': prof.user.name,
                'providerEmail': prof.user.email,
                'providerPhone': prof.user.phone,
                'city': prof.city,
                'dueAmount': 0.0,
                'dueRowCount': 0,
                'isSuspended': bool(prof.isSuspended),
                'dueGraceDeadline': prof.dueGraceDeadline.isoformat() if prof.dueGraceDeadline else None,
                'suspendedAt': prof.suspendedAt.isoformat() if prof.suspendedAt else None,
                'suspendedReason': prof.suspendedReason,
            }
        provider_due_map[pid]['dueAmount'] = round(provider_due_map[pid]['dueAmount'] + rem, 2)
        provider_due_map[pid]['dueRowCount'] += 1

    for prof in ElectricianProfile.objects.filter(Q(isSuspended=True) | Q(dueGraceDeadline__isnull=False)).select_related('user'):
        pid = str(prof.id)
        if pid not in provider_due_map:
            provider_due_map[pid] = {
                'profileId': pid,
                'userId': str(prof.user_id),
                'providerName': prof.user.name,
                'providerEmail': prof.user.email,
                'providerPhone': prof.user.phone,
                'city': prof.city,
                'dueAmount': 0.0,
                'dueRowCount': 0,
                'isSuspended': bool(prof.isSuspended),
                'dueGraceDeadline': prof.dueGraceDeadline.isoformat() if prof.dueGraceDeadline else None,
                'suspendedAt': prof.suspendedAt.isoformat() if prof.suspendedAt else None,
                'suspendedReason': prof.suspendedReason,
            }

    provider_due_summary = sorted(
        provider_due_map.values(),
        key=lambda item: (not item['isSuspended'], not bool(item['dueGraceDeadline']), -item['dueAmount']),
    )
    suspended_providers = [p for p in provider_due_summary if p['isSuspended']]

    now_utc = timezone.now()
    pending_cash_qs = (
        Payment.objects.filter(method__in=['CASH', 'COD'], status=PaymentStatus.PENDING)
        .select_related('booking', 'customer', 'booking__electrician__user')
        .order_by('createdAt')
    )
    pending_cash_payments = []
    for cp in pending_cash_qs:
        age_mins = max(0, int((now_utc - cp.createdAt).total_seconds() // 60)) if cp.createdAt else 0
        pending_cash_payments.append({
            'id': str(cp.id),
            'bookingId': str(cp.booking_id),
            'bookingNumber': cp.booking.bookingNumber if cp.booking else '',
            'customerName': cp.customer.name if cp.customer else 'Customer',
            'providerName': (
                cp.booking.electrician.user.name
                if cp.booking and cp.booking.electrician and cp.booking.electrician.user
                else 'Provider'
            ),
            'amount': round(float(cp.amount or 0.0), 2),
            'method': cp.method,
            'transactionId': cp.transactionId,
            'createdAt': cp.createdAt.isoformat() if cp.createdAt else None,
            'waitingMinutes': age_mins,
        })

    return api_success(data={
        'commissionRate': get_commission_rate(),
        'commissionDueLimit': get_suspend_limit(),
        'commissionDueSuspendLimit': get_suspend_limit(),
        'commissionDueWarnLimit': get_warn_limit(),
        'dueGraceHours': get_grace_hours(),
        'totalCommission': total_commission,
        'onlineCommission': deducted_commission,
        'deductedCommission': deducted_commission,
        'cashPaidCommission': settled_commission,
        'cashSettledCommission': settled_commission,
        'settledCommission': settled_commission,
        'dueCommission': due_commission,
        'waivedCommission': waived_commission,
        'thisMonthCommission': this_month_commission,
        'reversedCommission': reversed_commission,
        'summary': {
            'totalCommissionEarned': total_commission,
            'deductedCommission': deducted_commission,
            'paidCommission': settled_commission,
            'settledCommission': settled_commission,
            'commissionThisMonth': this_month_commission,
            'commissionDueCash': due_commission,
            'commissionReversed': reversed_commission,
            'commissionWaived': waived_commission,
            'legacyCommissionEarned': legacy_commission_earned,
            'legacyEarnedCount': len(legacy_entries),
            'suspendedProvidersCount': len(suspended_providers),
            'pendingCashCount': len(pending_cash_payments),
            'totalCount': len(serialized_entries),
        },
        'pendingCashPayments': pending_cash_payments,
        'providerDueSummary': provider_due_summary,
        'suspendedProviders': suspended_providers,
        'entries': serialized_entries,
        'records': serialized_entries,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_settle_commission_view(request, id):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    entry = CommissionLedger.objects.select_for_update().select_related('booking', 'electrician__user').filter(id=id).first()
    if not entry:
        return api_error('Commission entry not found', code='NOT_FOUND', status_code=404)

    reason = str(request.data.get('reason') or 'Admin marked cash commission due as paid').strip()
    if entry.status == CommissionStatus.DUE:
        now = timezone.now()
        rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        entry.settledAmount = float(entry.commissionAmount or 0.0)
        entry.status = CommissionStatus.SETTLED
        entry.settledAt = now
        entry.settlementMethod = 'ADMIN_MANUAL'
        entry.settlementRef = f'ADM-{entry.booking.bookingNumber}'
        entry.save(update_fields=['settledAmount', 'status', 'settledAt', 'settlementMethod', 'settlementRef', 'updatedAt'])
        try:
            Notification.objects.create(
                user=entry.electrician.user,
                title=f'Commission Due Marked Paid for #{entry.booking.bookingNumber}',
                message=f'Admin marked ৳{rem:,.0f} cash commission on #{entry.booking.bookingNumber} as paid.',
                type='PAYMENT',
                entityType='CommissionLedger',
                entityId=str(entry.id),
            )
            AuditLog.objects.create(
                user=request.user,
                action='ADMIN_COMMISSION_MARKED_PAID',
                entityType='CommissionLedger',
                entityId=str(entry.id),
                details={'bookingNumber': entry.booking.bookingNumber, 'amount': rem, 'reason': reason, 'provider': entry.electrician.user.name},
            )
        except Exception:
            pass
        sync_provider_due_and_suspension(entry.electrician, actor=request.user)

    return api_success(data=CommissionLedgerSerializer(entry).data, message='Commission due marked paid.')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_waive_commission_view(request, id):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    entry = CommissionLedger.objects.select_for_update().select_related('booking', 'electrician__user').filter(id=id).first()
    if not entry:
        return api_error('Commission entry not found', code='NOT_FOUND', status_code=404)

    reason = str(request.data.get('reason') or '').strip()
    if not reason:
        return api_error('Audit reason is required to waive commission due.', code='REASON_REQUIRED', status_code=400)

    if entry.status == CommissionStatus.DUE:
        now = timezone.now()
        rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        entry.status = CommissionStatus.WAIVED
        entry.settledAt = now
        entry.settlementMethod = 'ADMIN_WAIVE'
        entry.settlementRef = f'WAIVE-{entry.booking.bookingNumber}'
        entry.save(update_fields=['status', 'settledAt', 'settlementMethod', 'settlementRef', 'updatedAt'])
        try:
            Notification.objects.create(
                user=entry.electrician.user,
                title=f'Commission Due Waived for #{entry.booking.bookingNumber}',
                message=f'Admin waived ৳{rem:,.0f} cash commission on #{entry.booking.bookingNumber}. Reason: {reason}',
                type='PAYMENT',
                entityType='CommissionLedger',
                entityId=str(entry.id),
            )
            AuditLog.objects.create(
                user=request.user,
                action='ADMIN_COMMISSION_WAIVED',
                entityType='CommissionLedger',
                entityId=str(entry.id),
                details={'bookingNumber': entry.booking.bookingNumber, 'waivedAmount': rem, 'reason': reason, 'provider': entry.electrician.user.name},
            )
        except Exception:
            pass
        sync_provider_due_and_suspension(entry.electrician, actor=request.user)

    return api_success(data=CommissionLedgerSerializer(entry).data, message='Commission waived.')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_settle_provider_due_view(request, profileId):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from electricians.models import ElectricianProfile
    profile = ElectricianProfile.objects.select_for_update().select_related('user').filter(id=profileId).first()
    if not profile:
        return api_error('Provider profile not found', code='NOT_FOUND', status_code=404)

    due_entries = list(
        CommissionLedger.objects.select_for_update().select_related('booking').filter(
            electrician=profile,
            status=CommissionStatus.DUE,
        )
    )
    if not due_entries:
        return api_error('Provider has no outstanding commission due.', code='NO_DUE_BALANCE', status_code=400)

    reason = str(request.data.get('reason') or 'Admin marked full cash commission due as paid').strip()
    now = timezone.now()
    ref_code = f'ADM-PROV-{uuid.uuid4().hex[:6].upper()}'
    total_settled = 0.0
    for entry in due_entries:
        rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        total_settled = round(total_settled + rem, 2)
        entry.settledAmount = float(entry.commissionAmount or 0.0)
        entry.status = CommissionStatus.SETTLED
        entry.settledAt = now
        entry.settlementMethod = 'ADMIN_MANUAL'
        entry.settlementRef = ref_code
        entry.save(update_fields=['settledAmount', 'status', 'settledAt', 'settlementMethod', 'settlementRef', 'updatedAt'])

    try:
        Notification.objects.create(
            user=profile.user,
            title='All Cash Commission Due Marked Paid',
            message=f'Admin marked ৳{total_settled:,.0f} of cash commission due as paid (Ref: {ref_code}).',
            type='PAYMENT',
            entityType='ElectricianProfile',
            entityId=str(profile.id),
        )
        AuditLog.objects.create(
            user=request.user,
            action='ADMIN_PROVIDER_DUE_MARKED_PAID',
            entityType='ElectricianProfile',
            entityId=str(profile.id),
            details={'provider': profile.user.name, 'amount': total_settled, 'ref': ref_code, 'reason': reason, 'entryCount': len(due_entries)},
        )
    except Exception:
        pass

    sync_res = sync_provider_due_and_suspension(profile, actor=request.user)
    return api_success(data={'paidAmount': total_settled, 'settledAmount': total_settled, 'ref': ref_code, **sync_res}, message='Provider commission due marked paid.')


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_waive_provider_due_view(request, profileId):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    from electricians.models import ElectricianProfile
    profile = ElectricianProfile.objects.select_for_update().select_related('user').filter(id=profileId).first()
    if not profile:
        return api_error('Provider profile not found', code='NOT_FOUND', status_code=404)

    reason = str(request.data.get('reason') or '').strip()
    if not reason:
        return api_error('Audit reason is required to waive provider commission due.', code='REASON_REQUIRED', status_code=400)

    due_entries = list(
        CommissionLedger.objects.select_for_update().select_related('booking').filter(
            electrician=profile,
            status=CommissionStatus.DUE,
        )
    )
    if not due_entries:
        return api_error('Provider has no outstanding commission due.', code='NO_DUE_BALANCE', status_code=400)

    now = timezone.now()
    ref_code = f'WAIVE-PROV-{uuid.uuid4().hex[:6].upper()}'
    total_waived = 0.0
    for entry in due_entries:
        rem = round(max(0.0, float(entry.commissionAmount or 0.0) - float(entry.settledAmount or 0.0)), 2)
        total_waived = round(total_waived + rem, 2)
        entry.status = CommissionStatus.WAIVED
        entry.settledAt = now
        entry.settlementMethod = 'ADMIN_WAIVE'
        entry.settlementRef = ref_code
        entry.save(update_fields=['status', 'settledAt', 'settlementMethod', 'settlementRef', 'updatedAt'])

    try:
        Notification.objects.create(
            user=profile.user,
            title='Cash Commission Due Waived',
            message=f'Admin waived ৳{total_waived:,.0f} of cash commission due (Ref: {ref_code}). Reason: {reason}',
            type='PAYMENT',
            entityType='ElectricianProfile',
            entityId=str(profile.id),
        )
        AuditLog.objects.create(
            user=request.user,
            action='ADMIN_PROVIDER_DUE_WAIVED',
            entityType='ElectricianProfile',
            entityId=str(profile.id),
            details={'provider': profile.user.name, 'waivedAmount': total_waived, 'ref': ref_code, 'reason': reason, 'entryCount': len(due_entries)},
        )
    except Exception:
        pass

    sync_res = sync_provider_due_and_suspension(profile, actor=request.user)
    return api_success(data={'waivedAmount': total_waived, 'ref': ref_code, **sync_res}, message='Provider commission due waived.')


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_withdrawals_list(request):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    rows = WithdrawalRequest.objects.select_related('electrician__user').order_by('-createdAt')[:100]
    data = [
        {
            **WithdrawalRequestSerializer(w).data,
            'providerName': w.electrician.user.name if w.electrician and w.electrician.user else 'Provider',
            'providerEmail': w.electrician.user.email if w.electrician and w.electrician.user else '',
        }
        for w in rows
    ]
    return api_success(data={
        'threshold': get_withdrawal_review_threshold(),
        'withdrawals': data,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_review_withdrawal(request, id):
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    withdrawal = WithdrawalRequest.objects.select_for_update().select_related('electrician__user').filter(id=id).first()
    if not withdrawal:
        return api_error('Withdrawal request not found', code='NOT_FOUND', status_code=404)
    if withdrawal.status != WithdrawalStatus.PENDING:
        return api_error('Only pending withdrawal requests can be reviewed.', code='INVALID_STATUS', status_code=400)

    action = str(request.data.get('action') or 'APPROVE').upper().strip()
    now = timezone.now()
    payout_trx_id = str(
        request.data.get('payoutTransactionId') or request.data.get('trxId') or ''
    ).strip()[:120]
    review_note = str(request.data.get('reason') or request.data.get('note') or '').strip()

    if action == 'REJECT':
        reason = review_note or 'Rejected by administrator'
        withdrawal.status = WithdrawalStatus.FAILED
        withdrawal.reviewNote = reason
        withdrawal.reviewedBy = request.user
        withdrawal.reviewedAt = now
        withdrawal.save(update_fields=['status', 'reviewNote', 'reviewedBy', 'reviewedAt', 'updatedAt'])
        msg = f'Withdrawal request {withdrawal.referenceCode} (৳{withdrawal.amount:,.0f}) was rejected and returned to your withdrawable balance. Reason: {reason}'
        audit_action = 'ADMIN_WITHDRAWAL_REJECTED'
    else:
        from .payout_service import payout_service
        payout_service.send(
            withdrawal,
            actor=request.user,
            trx_id=payout_trx_id,
            note=review_note,
        )
        trx_suffix = f' (Payout TrxID: {withdrawal.payoutTransactionId})' if withdrawal.payoutTransactionId else ''
        msg = f'Your withdrawal request {withdrawal.referenceCode} (৳{withdrawal.amount:,.0f}) has been approved and paid{trx_suffix}.'
        audit_action = 'ADMIN_WITHDRAWAL_APPROVED'

    try:
        if withdrawal.electrician and withdrawal.electrician.user:
            Notification.objects.create(
                user=withdrawal.electrician.user,
                title=f'Withdrawal {"Approved" if action != "REJECT" else "Rejected"} ({withdrawal.referenceCode})',
                message=msg,
                type='PAYMENT',
                entityType='WithdrawalRequest',
                entityId=str(withdrawal.id),
            )
        AuditLog.objects.create(
            user=request.user,
            action=audit_action,
            entityType='WithdrawalRequest',
            entityId=str(withdrawal.id),
            details={
                'referenceCode': withdrawal.referenceCode,
                'amount': float(withdrawal.amount),
                'action': action,
                'payoutTransactionId': payout_trx_id or None,
                'reviewNote': review_note or None,
            },
        )
    except Exception:
        pass

    return api_success(data=WithdrawalRequestSerializer(withdrawal).data, message=f'Withdrawal {withdrawal.status.lower()}.')


@api_view(['GET', 'PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def admin_system_settings_view(request):
    """Admin-only GET/UPDATE endpoint for DB-persisted VoltFix business rules."""
    if getattr(request.user, 'role', '') != 'ADMIN':
        return api_error('Forbidden: Admin access required', code='FORBIDDEN', status_code=403)

    if request.method == 'GET':
        return api_success(data=get_effective_system_settings())

    current = get_effective_system_settings()
    data = request.data if isinstance(request.data, dict) else {}

    def _parse_float(key, default_val, label, min_val=0.0, max_val=None):
        raw = data.get(key, default_val)
        try:
            val = float(raw)
        except (TypeError, ValueError):
            raise ValueError(f'{label} must be a valid number.')
        if val < min_val:
            raise ValueError(f'{label} cannot be less than {min_val:g}.')
        if max_val is not None and val > max_val:
            raise ValueError(f'{label} cannot exceed {max_val:g}.')
        return round(val, 4 if key == 'commissionPercentage' else 2)

    try:
        comm_pct = _parse_float('commissionPercentage', current['commissionPercentage'], 'Commission percentage', 0.0, 100.0)
        min_wd = _parse_float('minOnlineWithdraw', current['minOnlineWithdraw'], 'Minimum online withdraw', 0.0)
        daily_max = _parse_float('dailyMaxOnlineWithdraw', current['dailyMaxOnlineWithdraw'], 'Daily maximum online withdraw', 0.0)
        due_limit = _parse_float('commissionDueLimit', current['commissionDueLimit'], 'Commission Due limit', 0.0)
        grace_hrs = _parse_float('dueGraceHours', current['dueGraceHours'], 'Grace hours', 0.0)
    except ValueError as exc:
        return api_error(str(exc), code='INVALID_SYSTEM_SETTINGS', status_code=400)

    if daily_max > 0 and min_wd > daily_max:
        return api_error(
            'Minimum online withdraw cannot exceed Daily maximum online withdraw.',
            code='INVALID_SYSTEM_SETTINGS',
            status_code=400,
        )

    raw_block = data.get('blockMultiplePendingWithdrawals', current['blockMultiplePendingWithdrawals'])
    if isinstance(raw_block, bool):
        block_pending = raw_block
    elif str(raw_block).lower() in ('true', '1', 'yes', 'on'):
        block_pending = True
    elif str(raw_block).lower() in ('false', '0', 'no', 'off'):
        block_pending = False
    else:
        return api_error(
            'blockMultiplePendingWithdrawals must be a boolean.',
            code='INVALID_SYSTEM_SETTINGS',
            status_code=400,
        )

    row, _ = SystemSettings.objects.update_or_create(
        key='default',
        defaults={
            'commissionPercentage': comm_pct,
            'minOnlineWithdraw': min_wd,
            'dailyMaxOnlineWithdraw': daily_max,
            'blockMultiplePendingWithdrawals': block_pending,
            'commissionDueLimit': due_limit,
            'dueGraceHours': grace_hrs,
            'updatedBy': request.user,
        },
    )

    after = get_effective_system_settings()
    try:
        AuditLog.objects.create(
            user=request.user,
            action='ADMIN_UPDATE_SYSTEM_SETTINGS',
            entityType='SystemSettings',
            entityId=str(row.id),
            details={'before': current, 'after': after},
        )
    except Exception:
        pass

    return api_success(data=after, message='System settings updated.')
