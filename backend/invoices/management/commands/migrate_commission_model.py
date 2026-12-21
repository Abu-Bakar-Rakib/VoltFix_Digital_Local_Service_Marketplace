from django.core.management.base import BaseCommand
from django.db import transaction
from invoices.models import Invoice, Payment, PaymentStatus, CommissionLedger, CommissionStatus
from invoices.views import calculate_commission_split, get_commission_rate


class Command(BaseCommand):
    help = 'Idempotently migrates existing invoices, payments, and commission ledger entries to the 10% commission model.'

    @transaction.atomic
    def handle(self, *args, **options):
        rate = get_commission_rate()
        updated_invoices = 0
        for inv in Invoice.objects.all():
            subtotal = round(float(inv.laborCost or 0.0) + float(inv.partsCost or 0.0) + float(inv.tax or 0.0), 2)
            # If totalAmount had the old 10% fee added on top (e.g. 1320 instead of 1200), restore customer total to subtotal
            if subtotal > 0 and abs(float(inv.totalAmount or 0.0) - subtotal) > 0.5:
                inv.totalAmount = subtotal
            _, commission, _, _ = calculate_commission_split(inv.totalAmount)
            if abs(float(inv.platformFee or 0.0) - commission) > 0.01 or abs(float(inv.totalAmount or 0.0) - subtotal) > 0.01:
                inv.platformFee = commission
                inv.save(update_fields=['totalAmount', 'platformFee', 'updatedAt'])
                updated_invoices += 1

        updated_payments = 0
        ledger_synced = 0
        for pay in Payment.objects.select_related('booking', 'booking__electrician', 'booking__customer', 'invoice').all():
            gross = float(pay.invoice.totalAmount) if pay.invoice and pay.invoice.totalAmount else float(pay.amount or 0.0)
            # If payment was paid under the old 1.1x model without an invoice or before invoice correction
            if pay.invoice and abs(float(pay.amount or 0.0) - gross) > 0.5:
                pay.amount = gross
                updated_payments += 1
            gross, commission, net_payout, _ = calculate_commission_split(pay.amount)
            meta = dict(pay.metadata or {})
            meta['grossAmount'] = gross
            meta['commissionRate'] = rate
            meta['platformFee'] = commission
            meta['payoutAmount'] = net_payout
            pay.metadata = meta
            pay.save(update_fields=['amount', 'metadata', 'updatedAt'])

            if pay.booking and pay.booking.electrician and pay.booking.customer and pay.status in (PaymentStatus.COMPLETED, PaymentStatus.REFUNDED):
                is_cash = str(pay.method or '').upper() in ('COD', 'CASH')
                if pay.status == PaymentStatus.REFUNDED or pay.booking.status == 'CANCELLED':
                    status = CommissionStatus.REVERSED
                elif is_cash:
                    status = CommissionStatus.DUE
                else:
                    status = CommissionStatus.DEDUCTED

                CommissionLedger.objects.update_or_create(
                    payment=pay,
                    defaults={
                        'booking': pay.booking,
                        'invoice': pay.invoice,
                        'electrician': pay.booking.electrician,
                        'customer': pay.booking.customer,
                        'grossAmount': gross,
                        'commissionRate': rate,
                        'commissionAmount': commission,
                        'netPayout': net_payout,
                        'paymentMethod': str(pay.method or 'ONLINE').upper(),
                        'status': status,
                    },
                )
                ledger_synced += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'Commission model migration complete: {updated_invoices} invoices updated, '
                f'{updated_payments} payments adjusted, {ledger_synced} CommissionLedger rows synced.'
            )
        )
