import random
import string
from datetime import datetime
from django.utils import timezone
from django.db import transaction
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from voltfix.response import api_success, api_error
from .models import Invoice, InvoiceStatus, Payment, PaymentStatus
from .serializers import InvoiceSerializer, PaymentSerializer
from bookings.models import Booking, BookingStatus, BookingStatusHistory
from accounts.models import Notification

def _create_invoice_impl(request, bookingId):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Only electricians can create invoices', code='FORBIDDEN', status_code=403)

    with transaction.atomic():
        booking = Booking.objects.select_for_update().filter(id=bookingId).first()
        if not booking:
            return api_error('Booking not found', code='NOT_FOUND', status_code=404)

        if booking.electrician_id != profile.id and getattr(request.user, 'role', '') != 'ADMIN':
            return api_error('Only the assigned electrician can create an invoice for this booking', code='FORBIDDEN', status_code=403)

        existing_invoice = Invoice.objects.filter(booking=booking).first()
        if (existing_invoice and existing_invoice.status == InvoiceStatus.PAID) or Payment.objects.filter(
            booking=booking, status=PaymentStatus.COMPLETED
        ).exists():
            return api_error('Payment has already been completed for this booking; invoice cannot be issued or modified.', code='ALREADY_PAID', status_code=400)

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

        platform_fee = round((labor_cost + parts_cost) * 0.10, 2)
        total_amount = round(labor_cost + parts_cost + tax + platform_fee, 2)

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
    if not invoice.electrician and electrician:
        invoice.electrician = electrician
    invoice.status = InvoiceStatus.PAID
    invoice.approvedAt = now
    invoice.save()

    amount = float(data.get('amount', invoice.totalAmount))
    platform_fee = round(float(invoice.platformFee or (amount * 0.10)), 2)
    net_payout = round(max(0.0, amount - platform_fee), 2)
    raw_method = str(data.get('method', 'COD')).upper().strip()
    auto_disbursed = raw_method not in ('COD', 'CASH') and provider_user is not None

    # Friendly method names for receipts and notifications
    method_labels = {
        'BKASH': 'bKash (MFS)',
        'NAGAD': 'Nagad (MFS)',
        'ROCKET': 'Rocket (MFS)',
        'MOBILE_BANKING': f"Mobile Banking ({data.get('provider', 'MFS')})",
        'CARD': f"Card Payment ({data.get('cardBrand', 'Credit/Debit')})",
        'COD': 'Cash',
        'CASH': 'Cash',
        'ONLINE_SANDBOX': 'Online Sandbox',
        'WALLET': 'Digital Wallet'
    }
    method_display = method_labels.get(raw_method, raw_method)

    # Clean transaction ID
    client_txn = data.get('transactionId') or data.get('trxId')
    if client_txn and str(client_txn).strip():
        txn_id = str(client_txn).strip().upper()
    else:
        rand_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=8))
        prefix = raw_method[:4] if raw_method in ['BKASH', 'NAGAD', 'ROCKET', 'CARD', 'COD'] else 'PAY'
        txn_id = f"TXN-{prefix}-{rand_code}"

    metadata = {
        'provider': data.get('provider') or ('bKash' if raw_method == 'BKASH' else ('Nagad' if raw_method == 'NAGAD' else ('Rocket' if raw_method == 'ROCKET' else raw_method))),
        'accountNumber': data.get('accountNumber') or data.get('phone'),
        'cardBrand': data.get('cardBrand'),
        'cardLast4': data.get('cardLast4'),
        'cardHolder': data.get('cardHolder'),
        'notes': data.get('notes'),
        'settledAt': now.isoformat(),
        'methodDisplay': method_display,
        'autoSettledToProvider': auto_disbursed,
        'payoutStatus': 'SENT' if auto_disbursed else 'CASH_ON_SITE',
        'payoutAmount': net_payout,
        'platformFee': platform_fee,
        'providerName': provider_user.name if provider_user else None,
        'providerPhone': provider_user.phone if provider_user else None,
        'payoutDisbursedAt': now.isoformat() if auto_disbursed else None,
    }

    payment = Payment.objects.create(
        booking=booking,
        invoice=invoice,
        customer=request.user,
        amount=amount,
        currency='BDT',
        method=raw_method,
        status=PaymentStatus.COMPLETED,
        transactionId=txn_id,
        metadata=metadata,
        acknowledgedAt=now if auto_disbursed else None,
        acknowledgedBy=provider_user if auto_disbursed else None,
    )

    # Advance booking status to COMPLETED if not already COMPLETED or CANCELLED
    original_status = booking.status
    if booking.status not in [BookingStatus.COMPLETED, BookingStatus.CANCELLED]:
        booking.status = BookingStatus.COMPLETED
        booking.save()

        BookingStatusHistory.objects.create(
            booking=booking,
            fromStatus=original_status,
            toStatus=BookingStatus.COMPLETED,
            changedBy=request.user,
            reason=f'Service completed & paid ৳{amount:.2f} via {method_display}'
        )
    elif auto_disbursed and provider_user:
        BookingStatusHistory.objects.create(
            booking=booking,
            fromStatus=booking.status,
            toStatus=booking.status,
            changedBy=request.user,
            reason=f'৳{net_payout:.2f} automatically sent to {provider_user.name} via {method_display} (TrxID: {txn_id})'
        )

    # In-app notifications
    try:
        Notification.objects.create(
            user=booking.customer,
            title='Payment Confirmed',
            message=(
                f'Your payment of ৳{amount:.2f} for booking #{booking.bookingNumber} was successful ({method_display}) and automatically sent to {provider_user.name}. TrxID: {txn_id}.'
                if auto_disbursed and provider_user
                else f'Your payment of ৳{amount:.2f} for booking #{booking.bookingNumber} was successful ({method_display}). TrxID: {txn_id}.'
            ),
            type='PAYMENT',
            entityId=str(booking.id),
            entityType='BOOKING'
        )

        if provider_user:
            Notification.objects.create(
                user=provider_user,
                title='Automatic Payout Sent' if auto_disbursed else 'Job Payment Received',
                message=(
                    f'৳{net_payout:.2f} (from ৳{amount:.2f} paid via {method_display}) has been automatically sent to your account ({provider_user.phone or "VoltFix Wallet"}) for job #{booking.bookingNumber}. TrxID: {txn_id}.'
                    if auto_disbursed
                    else f'Payment of ৳{amount:.2f} received for job #{booking.bookingNumber} via {method_display}. TrxID: {txn_id}.'
                ),
                type='PAYMENT',
                entityId=str(booking.id),
                entityType='BOOKING'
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
                'status': 'PAID',
                'paidAt': now.isoformat(),
                'metadata': metadata,
                'providerPayout': {
                    'autoSettled': auto_disbursed,
                    'payoutStatus': 'SENT' if auto_disbursed else 'CASH_ON_SITE',
                    'payoutAmount': net_payout,
                    'platformFee': platform_fee,
                    'providerName': provider_user.name if provider_user else None,
                    'providerPhone': provider_user.phone if provider_user else None,
                },
            }
        },
        message=f'Payment of ৳{amount:.2f} processed successfully via {method_display}.',
        status_code=201
    )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_earnings(request):
    profile = getattr(request.user, 'electricianProfile', None)
    if not profile:
        return api_error('Electrician profile not found', code='FORBIDDEN', status_code=403)

    from django.db.models import Sum, Count, Q
    paid_invoices = Invoice.objects.filter(
        Q(electrician=profile) | Q(booking__electrician=profile),
        status=InvoiceStatus.PAID
    ).distinct()

    completed_payments = Payment.objects.filter(
        booking__electrician=profile,
        status=PaymentStatus.COMPLETED
    ).distinct()

    total_gross = paid_invoices.aggregate(sum=Sum('totalAmount'))['sum'] or 0.0
    if not total_gross and completed_payments.exists():
        total_gross = completed_payments.aggregate(sum=Sum('amount'))['sum'] or 0.0

    total_labor = paid_invoices.aggregate(sum=Sum('laborCost'))['sum'] or 0.0
    total_parts = paid_invoices.aggregate(sum=Sum('partsCost'))['sum'] or 0.0
    total_platform_fees = paid_invoices.aggregate(sum=Sum('platformFee'))['sum'] or 0.0

    if (total_labor + total_parts) > 0:
        total_net = round(total_labor + total_parts, 2)
    else:
        total_net = round(total_gross * 0.90, 2)

    total_payouts_count = max(paid_invoices.count(), completed_payments.count())

    return api_success(data={
        'totalNet': total_net,
        'totalEarnings': total_gross,
        'totalGross': total_gross,
        'platformFee': round(total_platform_fees or (total_gross * 0.10), 2),
        'availableBalance': total_net,
        'completedPayouts': total_payouts_count,
        'completedJobs': total_payouts_count,
        'totalPayouts': total_payouts_count,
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

    if payment.status != PaymentStatus.COMPLETED:
        return api_error('Only completed payments can be acknowledged', code='INVALID_STATUS', status_code=400)

    if payment.acknowledgedAt:
        return api_success(data=PaymentSerializer(payment).data, message='Payment receipt already acknowledged.')

    payment.acknowledgedAt = timezone.now()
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
