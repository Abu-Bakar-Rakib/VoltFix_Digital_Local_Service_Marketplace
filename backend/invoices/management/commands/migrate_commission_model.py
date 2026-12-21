from django.core.management.base import BaseCommand
from django.db import transaction
from bookings.models import QuoteStatus
from invoices.models import Invoice, InvoiceStatus, Payment, PaymentStatus, CommissionLedger, CommissionStatus
from invoices.views import calculate_commission_split, get_commission_rate


class Command(BaseCommand):
    help = 'Audits and idempotently migrates unpaid old-model jobs to the 10% commission model while preserving legacy paid invoices.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Print audit counts and planned changes without modifying the database.',
        )

    def _compute_plan(self):
        rate = get_commission_rate()
        plan = {
            'unpaid_invoices_to_fix': [],
            'booking_prices_to_fix': [],
            'paid_legacy_count': 0,
            'paid_new_count': 0,
            'payment_meta_updates': 0,
            'ledger_syncs': [],
            'due_before': 0.0,
            'due_after': 0.0,
            'net_before': 0.0,
            'net_after': 0.0,
            'awaiting_before': 0.0,
            'awaiting_after': 0.0,
        }

        for ledger in CommissionLedger.objects.exclude(status=CommissionStatus.REVERSED):
            plan['net_before'] = round(plan['net_before'] + float(ledger.netPayout or 0.0), 2)
            if ledger.status == CommissionStatus.DUE:
                rem = max(0.0, float(ledger.commissionAmount or 0.0) - float(ledger.settledAmount or 0.0))
                plan['due_before'] = round(plan['due_before'] + rem, 2)

        for inv in Invoice.objects.select_related('booking').all():
            orig_total = round(float(inv.totalAmount or 0.0), 2)
            orig_fee = round(float(inv.platformFee or 0.0), 2)
            subtotal = round(float(inv.laborCost or 0.0) + float(inv.partsCost or 0.0) + float(inv.tax or 0.0), 2)

            if inv.status != InvoiceStatus.PAID:
                plan['awaiting_before'] = round(plan['awaiting_before'] + orig_total, 2)
                new_total = subtotal if subtotal > 0 else orig_total
                _, new_fee, _, _ = calculate_commission_split(new_total)
                plan['awaiting_after'] = round(plan['awaiting_after'] + new_total, 2)

                if abs(orig_total - new_total) > 0.01 or abs(orig_fee - new_fee) > 0.01:
                    plan['unpaid_invoices_to_fix'].append({
                        'invoice': inv,
                        'bookingNumber': inv.booking.bookingNumber if inv.booking_id else inv.invoiceNumber,
                        'old_total': orig_total,
                        'new_total': new_total,
                        'old_fee': orig_fee,
                        'new_fee': new_fee,
                    })

                bk = inv.booking
                if bk and bk.estimatedPrice is not None:
                    acc_q = bk.quotes.filter(status=QuoteStatus.ACCEPTED).first()
                    target_est = float(acc_q.estimatedPrice) if acc_q and acc_q.estimatedPrice else None
                    if target_est and abs(float(bk.estimatedPrice) - target_est) > 0.5:
                        plan['booking_prices_to_fix'].append({
                            'booking': bk,
                            'old_est': float(bk.estimatedPrice),
                            'new_est': target_est,
                        })
            else:
                is_legacy = subtotal > 0 and orig_total > subtotal + 0.5
                if is_legacy:
                    plan['paid_legacy_count'] += 1
                else:
                    plan['paid_new_count'] += 1

        for pay in Payment.objects.select_related('booking', 'booking__electrician', 'booking__customer', 'invoice').all():
            inv = pay.invoice
            if inv and inv.status == InvoiceStatus.PAID:
                subtotal = round(float(inv.laborCost or 0.0) + float(inv.partsCost or 0.0) + float(inv.tax or 0.0), 2)
                gross = round(float(inv.totalAmount or pay.amount or 0.0), 2)
                is_legacy = subtotal > 0 and gross > subtotal + 0.5
                if is_legacy:
                    commission = round(float(inv.platformFee if inv.platformFee is not None else max(0.0, gross - subtotal)), 2)
                    net_payout = round(max(0.0, gross - commission), 2)
                else:
                    gross, commission, net_payout, _ = calculate_commission_split(gross)
            else:
                gross, commission, net_payout, _ = calculate_commission_split(pay.amount or 0.0)
                is_legacy = False

            meta = dict(pay.metadata or {})
            meta_needs_update = (
                abs(float(meta.get('grossAmount', -1)) - gross) > 0.01
                or abs(float(meta.get('platformFee', -1)) - commission) > 0.01
                or abs(float(meta.get('commissionAmount', -1)) - commission) > 0.01
                or abs(float(meta.get('payoutAmount', -1)) - net_payout) > 0.01
                or bool(meta.get('legacyFeeModel', False)) != is_legacy
            )
            if meta_needs_update:
                plan['payment_meta_updates'] += 1

            if pay.booking and pay.booking.electrician and pay.booking.customer and pay.status in (PaymentStatus.COMPLETED, PaymentStatus.REFUNDED):
                existing = CommissionLedger.objects.filter(payment=pay).first()
                is_cash = str(pay.method or '').upper() in ('COD', 'CASH')
                if pay.status == PaymentStatus.REFUNDED or pay.booking.status == 'CANCELLED':
                    target_status = CommissionStatus.REVERSED
                elif existing and existing.status == CommissionStatus.SETTLED:
                    target_status = CommissionStatus.SETTLED
                elif existing and existing.status == CommissionStatus.REVERSED:
                    target_status = CommissionStatus.REVERSED
                elif is_cash:
                    target_status = CommissionStatus.DUE
                else:
                    target_status = CommissionStatus.DEDUCTED

                settled_amt = float(existing.settledAmount) if existing else 0.0
                if target_status == CommissionStatus.SETTLED:
                    settled_amt = commission

                if target_status != CommissionStatus.REVERSED:
                    plan['net_after'] = round(plan['net_after'] + net_payout, 2)
                if target_status == CommissionStatus.DUE:
                    plan['due_after'] = round(plan['due_after'] + max(0.0, commission - settled_amt), 2)

                needs_date_sync = bool(
                    pay.createdAt
                    and (existing is None or abs((existing.createdAt - pay.createdAt).total_seconds()) > 60)
                )
                needs_sync = (
                    existing is None
                    or abs(float(existing.grossAmount) - gross) > 0.01
                    or abs(float(existing.commissionAmount) - commission) > 0.01
                    or abs(float(existing.netPayout) - net_payout) > 0.01
                    or bool(existing.isLegacy) != is_legacy
                    or existing.status != target_status
                    or abs(float(existing.settledAmount) - settled_amt) > 0.01
                    or needs_date_sync
                )
                if needs_sync:
                    plan['ledger_syncs'].append({
                        'payment': pay,
                        'existing': existing,
                        'booking': pay.booking,
                        'invoice': pay.invoice,
                        'electrician': pay.booking.electrician,
                        'customer': pay.booking.customer,
                        'gross': gross,
                        'rate': rate,
                        'commission': commission,
                        'settledAmount': settled_amt,
                        'net_payout': net_payout,
                        'method': str(pay.method or 'ONLINE').upper(),
                        'isLegacy': is_legacy,
                        'status': target_status,
                        'payCreatedAt': pay.createdAt,
                        'needs_date_sync': needs_date_sync,
                        'meta': meta,
                        'meta_needs_update': meta_needs_update,
                    })
                elif meta_needs_update:
                    plan['ledger_syncs'].append({
                        'payment': pay,
                        'ledger_only_meta': True,
                        'gross': gross,
                        'rate': rate,
                        'commission': commission,
                        'net_payout': net_payout,
                        'isLegacy': is_legacy,
                        'meta': meta,
                    })
            elif meta_needs_update:
                plan['ledger_syncs'].append({
                    'payment': pay,
                    'ledger_only_meta': True,
                    'gross': gross,
                    'rate': rate,
                    'commission': commission,
                    'net_payout': net_payout,
                    'isLegacy': is_legacy,
                    'meta': meta,
                })

        return plan

    @transaction.atomic
    def handle(self, *args, **options):
        dry_run = bool(options.get('dry_run'))
        plan = self._compute_plan()

        self.stdout.write(
            f"[{'DRY-RUN' if dry_run else 'APPLY'}] Audit summary: "
            f"{len(plan['unpaid_invoices_to_fix'])} unpaid invoices to recalculate, "
            f"{len(plan['booking_prices_to_fix'])} booking agreed prices to fix, "
            f"{plan['paid_legacy_count']} legacy paid invoices preserved, "
            f"{plan['paid_new_count']} commission-model paid invoices intact, "
            f"{plan['payment_meta_updates']} payment metadata updates, "
            f"{sum(1 for x in plan['ledger_syncs'] if not x.get('ledger_only_meta'))} CommissionLedger rows to sync."
        )
        self.stdout.write(
            f"Totals before -> after: Awaiting=৳{plan['awaiting_before']:.2f}->৳{plan['awaiting_after']:.2f}, "
            f"Net=৳{plan['net_before']:.2f}->৳{plan['net_after']:.2f}, "
            f"CashDue=৳{plan['due_before']:.2f}->৳{plan['due_after']:.2f}"
        )

        for item in plan['unpaid_invoices_to_fix']:
            self.stdout.write(
                f"  - Unpaid Invoice {item['bookingNumber']}: total ৳{item['old_total']:.2f}->৳{item['new_total']:.2f}, "
                f"commission ৳{item['old_fee']:.2f}->৳{item['new_fee']:.2f}"
            )

        if dry_run:
            return

        for item in plan['unpaid_invoices_to_fix']:
            inv = item['invoice']
            inv.totalAmount = item['new_total']
            inv.platformFee = item['new_fee']
            inv.save(update_fields=['totalAmount', 'platformFee', 'updatedAt'])

        for item in plan['booking_prices_to_fix']:
            bk = item['booking']
            bk.estimatedPrice = item['new_est']
            bk.save(update_fields=['estimatedPrice', 'updatedAt'])

        synced_ledgers = 0
        for row in plan['ledger_syncs']:
            pay = row['payment']
            if row.get('meta_needs_update') or row.get('ledger_only_meta'):
                meta = dict(row['meta'])
                meta['grossAmount'] = row['gross']
                meta['commissionRate'] = row['rate']
                meta['platformFee'] = row['commission']
                meta['commissionAmount'] = row['commission']
                meta['payoutAmount'] = row['net_payout']
                meta['legacyFeeModel'] = row['isLegacy']
                pay.metadata = meta
                pay.save(update_fields=['metadata', 'updatedAt'])

            if row.get('ledger_only_meta'):
                continue

            entry, _ = CommissionLedger.objects.update_or_create(
                payment=pay,
                defaults={
                    'booking': row['booking'],
                    'invoice': row['invoice'],
                    'electrician': row['electrician'],
                    'customer': row['customer'],
                    'grossAmount': row['gross'],
                    'commissionRate': row['rate'],
                    'commissionAmount': row['commission'],
                    'settledAmount': row['settledAmount'],
                    'netPayout': row['net_payout'],
                    'paymentMethod': row['method'],
                    'isLegacy': row['isLegacy'],
                    'status': row['status'],
                },
            )
            if row.get('needs_date_sync') and row.get('payCreatedAt'):
                CommissionLedger.objects.filter(id=entry.id).update(createdAt=row['payCreatedAt'])
            synced_ledgers += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Commission model migration complete: {len(plan['unpaid_invoices_to_fix'])} unpaid invoices recalculated, "
                f"{len(plan['booking_prices_to_fix'])} booking prices aligned, "
                f"{plan['paid_legacy_count']} legacy paid invoices preserved, "
                f"{plan['payment_meta_updates']} payment metadata entries synced, "
                f"{synced_ledgers} CommissionLedger rows updated."
            )
        )
