import hashlib
import json
import re
import urllib.parse
from unittest.mock import patch
from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from bookings.models import Booking, BookingStatus, BookingStatusHistory
from electricians.models import ElectricianProfile
from invoices.models import Invoice, InvoiceStatus, Payment, PaymentMethod, PaymentStatus, CommissionLedger, CommissionStatus
from accounts.models import Notification
from rest_framework.test import APIClient

User = get_user_model()

class PaymentBusinessLogicTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            email='customer_pay@test.com',
            password='password123',
            name='Payment Customer',
            role='CUSTOMER',
            phone='01711223344'
        )
        self.electrician_user = User.objects.create_user(
            email='electrician_pay@test.com',
            password='password123',
            name='Electrician Pro',
            role='SERVICE_PROVIDER',
            phone='01811223344'
        )
        self.electrician_profile = ElectricianProfile.objects.create(
            user=self.electrician_user,
            hourlyRate=350.0,
            city='Dhaka',
            verificationStatus='APPROVED',
        )
        self.booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Power tripping in main breaker box',
            scheduledAt=timezone.now(),
            addressStreet='Road 7, Dhanmondi',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED
        )

    def _issue_invoice(self, labor=350.0, parts=0.0):
        gross = round(labor + parts, 2)
        commission = float(round(max(0.0, labor) * 0.10))
        return Invoice.objects.create(
            booking=self.booking,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=labor,
            partsCost=parts,
            tax=0.0,
            platformFee=commission,
            totalAmount=gross,
            items=[{'description': 'Service & diagnostic', 'cost': labor}],
            notes='90-day warranty',
            status=InvoiceStatus.ISSUED,
        )

    def _pay_via_sandbox_sslcommerz(self, channel='bKash', booking=None):
        target_booking = booking or self.booking
        self.client.force_authenticate(user=self.customer)
        with override_settings(SSLCOMMERZ_STORE_ID='', SSLCOMMERZ_STORE_PASSWD='', SSLCOMMERZ_IS_LIVE=False):
            init_res = self.client.post(
                '/api/payments/sslcommerz/init',
                {'bookingId': str(target_booking.id)},
                format='json',
            )
            self.assertEqual(init_res.status_code, 200)
            tran_id = init_res.json()['data']['tranId']
            page_res = self.client.get(f'/api/payments/sslcommerz/sandbox-checkout?tran_id={tran_id}')
            self.assertEqual(page_res.status_code, 200)
            m = re.search(r'name="sandbox_sig" value="([^"]+)"', page_res.content.decode('utf-8'))
            self.assertIsNotNone(m)
            success_res = self.client.post(
                '/api/payments/sslcommerz/success',
                {'tran_id': tran_id, 'val_id': f'VAL-{tran_id}', 'card_type': channel, 'sandbox_sig': m.group(1)},
            )
            self.assertEqual(success_res.status_code, 302)
            self.assertIn('paymentStatus=success', success_res['Location'])
            return init_res, success_res

    def _pay_via_cash_and_ack(self, method='COD', amount=None, booking=None):
        target_booking = booking or self.booking
        self.client.force_authenticate(user=self.customer)
        payload = {'bookingId': str(target_booking.id), 'method': method}
        if amount is not None:
            payload['amount'] = amount
        pay_res = self.client.post('/api/payments/', payload, format='json')
        self.assertEqual(pay_res.status_code, 201)
        payment_id = pay_res.json()['data']['payment']['id']
        self.assertEqual(pay_res.json()['data']['payment']['status'], PaymentStatus.PENDING)
        self.client.force_authenticate(user=self.electrician_user)
        ack_res = self.client.post(f'/api/payments/{payment_id}/acknowledge', {}, format='json')
        self.assertEqual(ack_res.status_code, 200)
        return pay_res, ack_res

    def test_payment_blocked_without_provider_invoice(self):
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'COD',
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['error']['code'], 'INVOICE_REQUIRED')

    def test_payment_blocked_before_job_completed(self):
        in_progress_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Switchboard spark',
            scheduledAt=timezone.now(),
            addressStreet='Road 8, Dhanmondi',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone='01711223344',
            status=BookingStatus.IN_PROGRESS
        )
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(in_progress_booking.id),
            'amount': 350.0,
            'method': 'COD',
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['error']['code'], 'JOB_NOT_COMPLETED')

    def test_direct_online_payment_claim_rejected_must_use_sslcommerz(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        for bad_method in ('BKASH', 'NAGAD', 'ROCKET', 'CARD', 'SSLCOMMERZ'):
            response = self.client.post('/api/payments/', {
                'bookingId': str(self.booking.id),
                'amount': 350.0,
                'method': bad_method,
                'transactionId': f'FAKE-{bad_method}',
            }, format='json')
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()['error']['code'], 'PAYMENT_METHOD_NOT_ALLOWED')
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.ISSUED)

    def test_duplicate_payment_rejected(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        first = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'COD',
        }, format='json')
        self.assertEqual(first.status_code, 201)

        # Second cash attempt while pending is rejected
        pending_dup = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'COD',
        }, format='json')
        self.assertEqual(pending_dup.status_code, 400)
        self.assertEqual(pending_dup.json()['error']['code'], 'CASH_PAYMENT_PENDING')

        # After provider acknowledges, further payment is rejected as ALREADY_PAID
        payment_id = first.json()['data']['payment']['id']
        self.client.force_authenticate(user=self.electrician_user)
        self.assertEqual(self.client.post(f'/api/payments/{payment_id}/acknowledge', {}).status_code, 200)

        self.client.force_authenticate(user=self.customer)
        second = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'COD',
        }, format='json')
        self.assertEqual(second.status_code, 400)
        self.assertEqual(second.json()['error']['code'], 'ALREADY_PAID')

    def test_fake_or_mismatched_payment_amount_rejected(self):
        self._issue_invoice(labor=500.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        for wrong_amount in (0, -100, 1.0, 499.0):
            res = self.client.post('/api/payments/', {
                'bookingId': str(self.booking.id),
                'amount': wrong_amount,
                'method': 'CASH',
            }, format='json')
            self.assertEqual(res.status_code, 400)
            self.assertIn(res.json()['error']['code'], ('INVALID_AMOUNT', 'AMOUNT_MISMATCH'))

    def test_cash_on_delivery_stays_pending_until_provider_acknowledges(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'COD'
        }, format='json')

        self.assertEqual(response.status_code, 201)
        payment = Payment.objects.filter(booking=self.booking).first()
        self.assertEqual(payment.method, 'COD')
        self.assertEqual(payment.status, PaymentStatus.PENDING)
        self.assertTrue(payment.transactionId.startswith('TXN-COD-'))
        # Invoice must NOT become PAID and commission ledger NOT yet recorded until provider acknowledges
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.APPROVED)
        self.assertNotEqual(self.booking.invoice.status, InvoiceStatus.PAID)
        self.assertIsNone(CommissionLedger.objects.filter(booking=self.booking).first())

        # Unrelated user cannot acknowledge payment
        other_user = User.objects.create_user(email='stranger_ack@test.com', password='Password@123', name='Other', role='SERVICE_PROVIDER')
        self.client.force_authenticate(user=other_user)
        self.assertEqual(self.client.post(f'/api/payments/{payment.id}/acknowledge', {}).status_code, 403)

        # Provider acknowledges cash receipt -> payment COMPLETED, invoice PAID, CommissionLedger DUE
        self.client.force_authenticate(user=self.electrician_user)
        ack_res = self.client.post(f'/api/payments/{payment.id}/acknowledge', {})
        self.assertEqual(ack_res.status_code, 200)
        payment.refresh_from_db()
        self.booking.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.COMPLETED)
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.PAID)
        ledger = CommissionLedger.objects.filter(booking=self.booking).first()
        self.assertIsNotNone(ledger)
        self.assertEqual(ledger.status, CommissionStatus.DUE)
        self.assertEqual(ledger.commissionAmount, 35.0)
        self.assertEqual(ledger.netPayout, 315.0)

    def test_electrician_earnings_api(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        with self.settings(DEBUG=True):
            self._pay_via_sandbox_sslcommerz(channel='bKash')

        # Authenticate as electrician
        self.client.force_authenticate(user=self.electrician_user)
        earn_res = self.client.get('/api/payments/earnings')
        self.assertEqual(earn_res.status_code, 200)

        earn_data = earn_res.json()['data']
        self.assertIn('totalNet', earn_data)
        self.assertIn('totalEarnings', earn_data)
        self.assertIn('completedPayouts', earn_data)
        self.assertIn('completedJobs', earn_data)
        self.assertIn('availableBalance', earn_data)
        self.assertEqual(earn_data['totalNet'], 315.0)
        self.assertEqual(earn_data['totalCommission'], 35.0)
        self.assertEqual(earn_data['commissionDue'], 0.0)
        self.assertGreaterEqual(earn_data['completedPayouts'], 1)

    def test_issue_and_update_invoice_via_dispatch_endpoint(self):
        self.client.force_authenticate(user=self.electrician_user)
        create_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 500,
            'partsCost': 150,
            'items': [
                {'description': 'Main breaker diagnostic', 'cost': 500},
                {'description': 'MCB replacement', 'cost': 150},
            ],
            'notes': '90-day warranty',
        }, format='json')
        self.assertEqual(create_res.status_code, 201)
        payload = create_res.json()['data']
        self.assertEqual(payload['laborCost'], 500.0)
        self.assertEqual(payload['partsCost'], 150.0)
        self.assertEqual(payload['platformFee'], 50.0)
        self.assertEqual(payload['totalAmount'], 650.0)
        self.assertEqual(payload['netPayout'], 600.0)

        # Invoice is locked after issue: re-issuing/editing existing ISSUED invoice returns 400 INVOICE_LOCKED
        update_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 600,
            'partsCost': 100,
            'items': [{'description': 'Updated labor', 'cost': 600}],
            'notes': 'Updated warranty',
        }, format='json')
        self.assertEqual(update_res.status_code, 400)
        self.assertEqual(update_res.json()['error']['code'], 'INVOICE_LOCKED')

        # Fetching via GET dispatch endpoint preserves the original locked invoice (650.0)
        self.client.force_authenticate(user=self.customer)
        get_res = self.client.get(f'/api/invoices/{self.booking.id}')
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()['data']['totalAmount'], 650.0)

    def test_issue_zero_cost_invoice_allowed_and_rejects_negative_or_non_assigned(self):
        self.client.force_authenticate(user=self.electrician_user)
        neg_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': -50,
            'partsCost': 0,
            'items': [],
        }, format='json')
        self.assertEqual(neg_res.status_code, 400)
        self.assertEqual(neg_res.json()['error']['code'], 'INVALID_AMOUNT')

        zero_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 0,
            'partsCost': 0,
            'items': [],
            'notes': 'No labor or parts charged.',
        }, format='json')
        self.assertEqual(zero_res.status_code, 201)
        self.assertEqual(zero_res.json()['data']['totalAmount'], 0.0)

        # Customer cannot issue invoice
        self.client.force_authenticate(user=self.customer)
        cust_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 200,
            'partsCost': 0,
        }, format='json')
        self.assertEqual(cust_res.status_code, 403)

    def test_provider_cannot_issue_invoice_after_payment_completed(self):
        self._issue_invoice(labor=300.0, parts=0.0)
        with self.settings(DEBUG=True):
            self._pay_via_sandbox_sslcommerz()

        self.client.force_authenticate(user=self.electrician_user)
        reissue_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 400.0,
            'partsCost': 0.0,
        }, format='json')
        self.assertEqual(reissue_res.status_code, 400)
        self.assertEqual(reissue_res.json()['error']['code'], 'ALREADY_PAID')

    @override_settings(DEBUG=True, SSLCOMMERZ_STORE_ID='', SSLCOMMERZ_STORE_PASSWD='', SSLCOMMERZ_IS_LIVE=False)
    def test_sslcommerz_init_sandbox_and_success_settlement(self):
        from accounts.models import Notification

        self._issue_invoice(labor=400.0, parts=100.0)
        self.client.force_authenticate(user=self.customer)

        init_res = self.client.post(
            '/api/payments/sslcommerz/init',
            {'bookingId': str(self.booking.id)},
            format='json',
        )
        self.assertEqual(init_res.status_code, 200)
        init_data = init_res.json()['data']
        self.assertEqual(init_data['mode'], 'LOCAL_SANDBOX')
        self.assertTrue(init_data['tranId'].startswith('VFSSL-'))
        self.assertIn(init_data['tranId'], init_data['gatewayUrl'])

        # Sandbox HTML page renders cleanly with HMAC signature
        page_res = self.client.get(f"/api/payments/sslcommerz/sandbox-checkout?tran_id={init_data['tranId']}")
        self.assertEqual(page_res.status_code, 200)
        self.assertContains(page_res, 'SSL<span>COMMERZ</span>')
        sig_match = re.search(r'name="sandbox_sig" value="([^"]+)"', page_res.content.decode('utf-8'))
        self.assertIsNotNone(sig_match)

        # Missing/forged sandbox_sig must fail without settling payment
        forged_res = self.client.post(
            '/api/payments/sslcommerz/success',
            {'tran_id': init_data['tranId'], 'val_id': 'FORGED', 'sandbox_sig': '0' * 64},
        )
        self.assertEqual(forged_res.status_code, 302)
        self.assertIn('paymentStatus=failed', forged_res['Location'])
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.ISSUED)

        # Valid signed callback finalizes payment, updates invoice, sends notifications, and redirects
        success_res = self.client.post(
            '/api/payments/sslcommerz/success',
            {'tran_id': init_data['tranId'], 'val_id': 'VAL-123', 'card_type': 'bKash', 'sandbox_sig': sig_match.group(1)},
        )
        self.assertEqual(success_res.status_code, 302)
        self.assertIn(f'/bookings/{self.booking.id}?paymentStatus=success', success_res['Location'])

        payment = Payment.objects.get(transactionId=init_data['tranId'])
        self.assertEqual(payment.status, PaymentStatus.COMPLETED)
        self.assertEqual(payment.method, 'SSLCOMMERZ')
        self.assertEqual(payment.metadata['channel'], 'bKash')

        self.booking.refresh_from_db()
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.PAID)
        self.assertTrue(
            Notification.objects.filter(
                user=self.electrician_user,
                type='PAYMENT',
                entityId=str(self.booking.id),
            ).exists()
        )

    @override_settings(DEBUG=True, SSLCOMMERZ_STORE_ID='', SSLCOMMERZ_STORE_PASSWD='', SSLCOMMERZ_IS_LIVE=False)
    def test_sslcommerz_fail_and_cancel_callbacks(self):
        self._issue_invoice(labor=250.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        init_res = self.client.post(
            '/api/payments/sslcommerz/init',
            {'bookingId': str(self.booking.id)},
            format='json',
        )
        tran_id = init_res.json()['data']['tranId']

        fail_res = self.client.post('/api/payments/sslcommerz/fail', {'tran_id': tran_id})
        self.assertEqual(fail_res.status_code, 302)
        self.assertIn('paymentStatus=failed', fail_res['Location'])

        payment = Payment.objects.get(transactionId=tran_id)
        self.assertEqual(payment.status, PaymentStatus.FAILED)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.ISSUED)

    def test_sslcommerz_sandbox_disabled_in_production_and_validation_requires_creds(self):
        from invoices.views import _validate_sslcommerz_remote
        self._issue_invoice(labor=500.0, parts=0.0)
        with override_settings(DEBUG=False, ALLOW_SANDBOX_PAYMENTS=False, SSLCOMMERZ_STORE_ID='', SSLCOMMERZ_STORE_PASSWD='', SSLCOMMERZ_IS_LIVE=False):
            self.assertFalse(_validate_sslcommerz_remote('VAL-123', 'TXN-123', 500.0))

            self.client.force_authenticate(user=self.customer)
            sandbox_res = self.client.get('/api/payments/sslcommerz/sandbox-checkout?tran_id=VFSSL-TEST')
            self.assertEqual(sandbox_res.status_code, 404)

            init_res = self.client.post(
                '/api/payments/sslcommerz/init',
                {'bookingId': str(self.booking.id)},
                format='json',
            )
            self.assertEqual(init_res.status_code, 404)

    def test_commission_model_1200_and_admin_ledger_and_reversal(self):
        from invoices.views import reverse_booking_commission
        admin_user = User.objects.create_user(
            email='admin_comm@test.com',
            password='Password@123!',
            name='Admin User',
            role='ADMIN',
        )

        # Quote/Invoice 1200 -> customer pays 1200 via SSLCommerz -> commission 120, net payout 1080
        self._issue_invoice(labor=1200.0, parts=0.0)
        with self.settings(DEBUG=True):
            self._pay_via_sandbox_sslcommerz(channel='bKash')

        # Admin commission ledger shows 120.0 earned
        self.client.force_authenticate(user=admin_user)
        ledger_res = self.client.get('/api/admin/commissions')
        self.assertEqual(ledger_res.status_code, 200)
        ledger_data = ledger_res.json()['data']
        self.assertEqual(ledger_data['summary']['totalCommissionEarned'], 120.0)
        self.assertEqual(ledger_data['summary']['commissionDueCash'], 0.0)
        self.assertEqual(len(ledger_data['records']), 1)
        self.assertEqual(ledger_data['records'][0]['status'], CommissionStatus.DEDUCTED)

        # Reversing booking commission decreases admin & provider totals to 0
        reverse_booking_commission(self.booking)
        ledger_res_after = self.client.get('/api/admin/commissions')
        self.assertEqual(ledger_res_after.json()['data']['summary']['totalCommissionEarned'], 0.0)
        self.assertEqual(ledger_res_after.json()['data']['summary']['commissionReversed'], 120.0)

        self.client.force_authenticate(user=self.electrician_user)
        earn_after = self.client.get('/api/payments/earnings')
        self.assertEqual(earn_after.json()['data']['totalNet'], 0.0)

    def test_cash_commission_due_and_admin_settle_200_visit(self):
        admin_user = User.objects.create_user(
            email='admin_cash@test.com',
            password='Password@123!',
            name='Admin Cash',
            role='ADMIN',
        )
        # Direct visit 200 -> Cash (acknowledged by provider) -> commission 20 DUE, net 180
        self._issue_invoice(labor=200.0, parts=0.0)
        self._pay_via_cash_and_ack(method='CASH', amount=200.0)

        self.client.force_authenticate(user=self.electrician_user)
        earn_data = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_data['commissionDue'], 20.0)
        self.assertEqual(earn_data['totalNet'], 180.0)

        self.client.force_authenticate(user=admin_user)
        comm_res = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(comm_res['summary']['commissionDueCash'], 20.0)
        rec_id = comm_res['records'][0]['id']

        settle_res = self.client.post(f'/api/admin/commissions/{rec_id}/settle')
        self.assertEqual(settle_res.status_code, 200)
        self.assertEqual(settle_res.json()['data']['status'], CommissionStatus.SETTLED)
        self.assertIsNotNone(settle_res.json()['data']['settledAt'])

        comm_res_after = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(comm_res_after['summary']['commissionDueCash'], 0.0)
        self.assertEqual(comm_res_after['summary']['totalCommissionEarned'], 20.0)
        self.assertEqual(comm_res_after['summary']['settledCommission'], 20.0)

    def test_provider_cash_due_partial_fifo_and_full_sandbox_settlement(self):
        admin_user = User.objects.create_user(
            email='admin_fifo@test.com',
            password='Password@123!',
            name='Admin FIFO',
            role='ADMIN',
        )
        # Job 1 (older): 1200 COD -> 120 due
        self._issue_invoice(labor=1200.0, parts=0.0)
        self._pay_via_cash_and_ack(method='COD', amount=1200.0)

        # Job 2 (newer): 200 COD -> 20 due
        booking2 = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Outlet check',
            scheduledAt=timezone.now(),
            addressStreet='Road 9, Dhanmondi',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=booking2,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=20.0,
            totalAmount=200.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='COD', amount=200.0, booking=booking2)

        with self.settings(DEBUG=True):
            self.client.force_authenticate(user=self.electrician_user)
            earn = self.client.get('/api/payments/earnings').json()['data']
            self.assertEqual(earn['commissionDue'], 140.0)
            self.assertEqual(earn['totalBalance'], 1400.0)
            self.assertEqual(len(earn['cashLedgerEntries']), 2)

            # Partial payment of 130 via bKash sandbox allocates 120 to older job (PAID/SETTLED) + 10 to newer job (DUE with 10 remaining)
            # without deducting from Total Balance (remains 1400.0)
            part_res = self.client.post('/api/payments/commission-due/pay', {'amount': 130, 'method': 'BKASH_SANDBOX'}, format='json')
            self.assertEqual(part_res.status_code, 200)
            self.assertEqual(part_res.json()['data']['paidAmount'], 130.0)
            self.assertEqual(part_res.json()['data']['paymentMethod'], 'bKash (Personal)')
            self.assertEqual(part_res.json()['data']['remainingTotalDue'], 10.0)
            self.assertEqual(part_res.json()['data']['totalBalance'], 1400.0)
            self.assertEqual(part_res.json()['data']['settledEntries'][0]['displayStatus'], 'PAID')

            # Paying 5 from Total Balance (WALLET_BALANCE) deducts 5 from Total Balance (1400 -> 1395),
            # then paying remaining 5 via SSLCommerz Sandbox leaves Total Balance unchanged at 1395.0
            l_old = CommissionLedger.objects.get(booking=self.booking)
            l_new = CommissionLedger.objects.get(booking=booking2)
            self.assertEqual(l_old.status, CommissionStatus.SETTLED)
            self.assertEqual(l_new.status, CommissionStatus.DUE)
            self.assertEqual(l_new.settledAmount, 10.0)

            self.client.force_authenticate(user=admin_user)
            adm = self.client.get('/api/admin/commissions').json()['data']['summary']
            self.assertEqual(adm['totalCommissionEarned'], 130.0)
            self.assertEqual(adm['commissionDueCash'], 10.0)

            self.client.force_authenticate(user=self.electrician_user)
            wallet_final = self.client.post('/api/payments/commission-due/pay', {'amount': 5, 'method': 'WALLET_BALANCE'}, format='json')
            self.assertEqual(wallet_final.status_code, 200)
            self.assertEqual(wallet_final.json()['data']['source'], 'TOTAL_BALANCE')
            self.assertEqual(wallet_final.json()['data']['remainingTotalDue'], 5.0)
            self.assertEqual(wallet_final.json()['data']['totalBalance'], 1395.0)

            # Pay remaining due via SSLCommerz Sandbox -> Total Balance remains 1395.0
            self.client.force_authenticate(user=self.electrician_user)
            full_res = self.client.post('/api/payments/commission-due/pay', {'method': 'SSLCOMMERZ_SANDBOX'}, format='json')
            self.assertEqual(full_res.status_code, 200)
            self.assertEqual(full_res.json()['data']['remainingTotalDue'], 0.0)
            self.assertEqual(full_res.json()['data']['totalBalance'], 1395.0)

    def test_cash_due_reversal_clears_provider_due_and_admin_totals(self):
        from invoices.views import reverse_booking_commission
        admin_user = User.objects.create_user(
            email='admin_rev_cash@test.com',
            password='Password@123!',
            name='Admin Rev Cash',
            role='ADMIN',
        )
        self._issue_invoice(labor=1200.0, parts=0.0)
        self._pay_via_cash_and_ack(method='CASH', amount=1200.0)
        reverse_booking_commission(self.booking)

        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['commissionDue'], 0.0)
        self.assertEqual(earn['totalNet'], 0.0)

        self.client.force_authenticate(user=admin_user)
        adm = self.client.get('/api/admin/commissions').json()['data']['summary']
        self.assertEqual(adm['totalCommissionEarned'], 0.0)
        self.assertEqual(adm['commissionDueCash'], 0.0)
        self.assertEqual(adm['commissionReversed'], 120.0)

    def test_migrate_commission_model_preserves_legacy_paid_and_fixes_unpaid_idempotently(self):
        from django.core.management import call_command
        # Booking 1: UNPAID legacy 1.1x invoice (1200 + 120 = 1320) -> must recalculate to 1200
        self.booking.status = BookingStatus.COMPLETED
        self.booking.estimatedPrice = 1200.0
        self.booking.save()
        unpaid_inv = Invoice.objects.create(
            booking=self.booking,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=120.0,
            totalAmount=1320.0,
            status=InvoiceStatus.ISSUED,
        )

        # Booking 2: PAID legacy 1.1x COD invoice (1200 + 120 = 1320) -> must keep 1320/120/1200 + isLegacy=True
        paid_bk = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Legacy paid job',
            scheduledAt=timezone.now(),
            addressStreet='Road 10, Dhanmondi',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        paid_inv = Invoice.objects.create(
            booking=paid_bk,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=120.0,
            totalAmount=1320.0,
            status=InvoiceStatus.PAID,
        )
        paid_pay = Payment.objects.create(
            booking=paid_bk,
            invoice=paid_inv,
            customer=self.customer,
            amount=1320.0,
            method=PaymentMethod.COD,
            status=PaymentStatus.COMPLETED,
        )

        call_command('migrate_commission_model')
        unpaid_inv.refresh_from_db()
        paid_inv.refresh_from_db()
        paid_pay.refresh_from_db()
        ledger = CommissionLedger.objects.get(payment=paid_pay)

        self.assertEqual(unpaid_inv.totalAmount, 1200.0)
        self.assertEqual(unpaid_inv.platformFee, 120.0)
        self.assertEqual(paid_inv.totalAmount, 1320.0)
        self.assertEqual(paid_pay.amount, 1320.0)
        self.assertTrue(ledger.isLegacy)
        self.assertEqual(ledger.grossAmount, 1320.0)
        self.assertEqual(ledger.commissionAmount, 120.0)
        self.assertEqual(ledger.netPayout, 1200.0)
        self.assertEqual(ledger.status, CommissionStatus.DUE)

        # Second run changes nothing
        call_command('migrate_commission_model')
        ledger.refresh_from_db()
        self.assertEqual(ledger.commissionAmount, 120.0)

    def test_wallet_online_1200_and_cash_1200_reconciliation(self):
        admin_user = User.objects.create_user(
            email='admin_wallet@test.com',
            password='Password@123!',
            name='Admin Wallet',
            role='ADMIN',
        )
        self.electrician_profile.verificationStatus = 'APPROVED'
        self.electrician_profile.save()

        # 1. Online 1200 sandbox paid -> onlineCommission +120, due unchanged (0), totalNet +1080, availableBalance +1080
        self._issue_invoice(labor=1200.0, parts=0.0)
        with self.settings(DEBUG=True):
            self._pay_via_sandbox_sslcommerz(channel='bKash')

        self.client.force_authenticate(user=self.electrician_user)
        earn1 = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn1['availableBalance'], 1080.0)
        self.assertEqual(earn1['totalNet'], 1080.0)
        self.assertEqual(earn1['totalBalance'], 1080.0)
        self.assertEqual(earn1['onlineCommission'], 120.0)
        self.assertEqual(earn1['commissionDue'], 0.0)
        self.assertFalse(earn1['isSuspended'])
        self.assertEqual(len(earn1['ledgerEntries']), 1)
        self.assertEqual(earn1['ledgerEntries'][0]['paymentMethod'], 'SSLCOMMERZ')
        self.assertEqual(earn1['ledgerEntries'][0]['status'], CommissionStatus.DEDUCTED)
        self.assertEqual(earn1['ledgerEntries'][0]['grossAmount'], 1200.0)
        self.assertEqual(earn1['ledgerEntries'][0]['commissionAmount'], 120.0)
        self.assertEqual(earn1['ledgerEntries'][0]['netPayout'], 1080.0)

        self.client.force_authenticate(user=admin_user)
        adm1_full = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(adm1_full['onlineCommission'], 120.0)
        self.assertEqual(adm1_full['summary']['commissionDueCash'], 0.0)
        self.assertEqual(adm1_full['summary']['totalCommissionEarned'], 120.0)

        # 2. Cash 1200 -> Commission Due +120, onlineCommission unchanged (120), availableBalance unchanged (1080), totalNet +1080 (2160)
        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Cash job 1200',
            scheduledAt=timezone.now(),
            addressStreet='Road 12, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_cash,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=120.0,
            totalAmount=1200.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=1200.0, booking=b_cash)

        self.client.force_authenticate(user=self.electrician_user)
        earn2 = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn2['availableBalance'], 1080.0)
        self.assertEqual(earn2['totalNet'], 2160.0)
        self.assertEqual(earn2['totalBalance'], 2280.0)
        self.assertEqual(earn2['onlineCommission'], 120.0)
        self.assertEqual(earn2['commissionDue'], 120.0)
        self.assertEqual(earn2['ledgerEntries'][0]['bookingNumber'], b_cash.bookingNumber)
        self.assertEqual(earn2['ledgerEntries'][0]['status'], CommissionStatus.DUE)

        # 3. Pay Cash due 120 from WALLET_BALANCE -> commissionDue 0, totalBalance drops 2280 -> 2160, admin cash-due outstanding 0
        with self.settings(DEBUG=True):
            settle_res = self.client.post('/api/payments/commission-due/pay', {'method': 'WALLET_BALANCE'}, format='json')
            self.assertEqual(settle_res.status_code, 200)
            self.assertEqual(settle_res.json()['data']['totalBalance'], 2160.0)
        earn3 = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn3['commissionDue'], 0.0)
        self.assertEqual(earn3['totalBalance'], 2160.0)
        self.assertEqual(earn3['onlineCommission'], 120.0)
        self.assertEqual(earn3['settledCommission'], 120.0)
        self.assertEqual(earn3['availableBalance'], 1080.0)

        self.client.force_authenticate(user=admin_user)
        adm3 = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(adm3['onlineCommission'], 120.0)
        self.assertEqual(adm3['cashSettledCommission'], 120.0)
        self.assertEqual(adm3['summary']['totalCommissionEarned'], 240.0)
        self.assertEqual(adm3['summary']['commissionDueCash'], 0.0)
        settled_row = [r for r in adm3['records'] if r['bookingId'] == str(b_cash.id)][0]
        self.assertEqual(settled_row['status'], CommissionStatus.SETTLED)

        # 4. Large Online job (৳6,000 -> ৳600 online commission >= ৳500) NEVER suspends account
        b_big_online = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Large online job 6000',
            scheduledAt=timezone.now(),
            addressStreet='Road 14, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_big_online,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=6000.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=600.0,
            totalAmount=6000.0,
            status=InvoiceStatus.ISSUED,
        )
        with self.settings(DEBUG=True):
            self._pay_via_sandbox_sslcommerz(channel='Visa', booking=b_big_online)
        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.client.force_authenticate(user=self.electrician_user)
        earn4 = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn4['onlineCommission'], 720.0)
        self.assertEqual(earn4['commissionDue'], 0.0)
        self.assertEqual(earn4['totalNet'], 7560.0)

    @override_settings(DEBUG=True, COMMISSION_DUE_SUSPEND_LIMIT=500.0, COMMISSION_DUE_WARN_LIMIT=400.0, WITHDRAWAL_REVIEW_THRESHOLD=5000.0)
    def test_commission_due_auto_suspension_at_500_and_partial_reactivation(self):
        from bookings.models import BookingType
        from accounts.models import AuditLog

        self.electrician_profile.verificationStatus = 'APPROVED'
        self.electrician_profile.latitude = 23.8103
        self.electrician_profile.longitude = 90.4125
        self.electrician_profile.isOnline = True
        self.electrician_profile.save()

        # First cash job 4200 -> 420 due (>= 400 warn limit, still NOT suspended)
        self._issue_invoice(labor=4200.0, parts=0.0)
        self._pay_via_cash_and_ack(method='COD', amount=4200.0)
        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)

        # Second cash job 1200 -> +120 due => total due 540 >= 500 -> starts 24h grace period (still ACTIVE)
        b2 = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Rewire floor panel',
            scheduledAt=timezone.now(),
            addressStreet='Road 4, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b2,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=120.0,
            totalAmount=1200.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=1200.0, booking=b2)

        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.assertIsNotNone(self.electrician_profile.dueGraceDeadline)
        self.assertTrue(AuditLog.objects.filter(action='PROVIDER_DUE_GRACE_STARTED', entityId=str(self.electrician_profile.id)).exists())
        self.assertTrue(Notification.objects.filter(user=self.electrician_user, title__icontains='7 Days').exists())

        # Still active & visible during 7-day grace period; wallet reports graceActive=True
        self.client.force_authenticate(user=self.electrician_user)
        grace_wallet = self.client.get('/api/payments/earnings').json()['data']
        self.assertFalse(grace_wallet['isSuspended'])
        self.assertTrue(grace_wallet['graceActive'])
        self.assertEqual(grace_wallet['dueGraceHours'], 168.0)
        self.assertEqual(grace_wallet['commissionDueLimit'], 500.0)

        self.client.force_authenticate(user=None)
        search_during_grace = self.client.get('/api/search/?lat=23.8103&lng=90.4125&radius=25')
        self.assertEqual(search_during_grace.status_code, 200)
        self.assertEqual(len(search_during_grace.json()['data']), 1)

        # Paying partial due 50 via bKash within grace drops due from 540 -> 490 (< 500), clearing warning cleanly without suspension
        self.client.force_authenticate(user=self.electrician_user)
        clear_res = self.client.post('/api/payments/commission-due/pay', {'amount': 50, 'method': 'BKASH_SANDBOX'}, format='json')
        self.assertEqual(clear_res.status_code, 200)
        self.assertTrue(clear_res.json()['data']['graceCleared'])
        self.assertFalse(clear_res.json()['data']['isSuspended'])
        self.assertIsNone(clear_res.json()['data']['dueGraceDeadline'])
        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.assertIsNone(self.electrician_profile.dueGraceDeadline)

        # Third cash job 200 -> +20 due => total due 510 >= 500 -> grace restarts
        b3 = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Check porch light',
            scheduledAt=timezone.now(),
            addressStreet='Road 4, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b3,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=20.0,
            totalAmount=200.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=200.0, booking=b3)
        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.assertIsNotNone(self.electrician_profile.dueGraceDeadline)

        # Simulate 7-day deadline elapsed -> search triggers auto-suspension!
        ElectricianProfile.objects.filter(id=self.electrician_profile.id).update(
            dueGraceDeadline=timezone.now() - timezone.timedelta(minutes=1)
        )

        # Hidden from public search once grace period expires
        self.client.force_authenticate(user=None)
        search_res = self.client.get('/api/search/?lat=23.8103&lng=90.4125&radius=25')
        self.assertEqual(search_res.status_code, 200)
        self.assertEqual(len(search_res.json()['data']), 0)

        self.electrician_profile.refresh_from_db()
        self.assertTrue(self.electrician_profile.isSuspended)
        self.assertIsNotNone(self.electrician_profile.suspendedAt)
        self.assertTrue(AuditLog.objects.filter(action='PROVIDER_AUTO_SUSPENDED', entityId=str(self.electrician_profile.id)).exists())
        self.assertTrue(Notification.objects.filter(user=self.electrician_user, title__icontains='Suspended').exists())

        # Direct booking blocked while suspended
        self.client.force_authenticate(user=self.customer)
        direct_res = self.client.post('/api/bookings/direct', {
            'electricianId': str(self.electrician_profile.id),
            'problemDescription': 'Direct test while suspended',
            'scheduledAt': (timezone.now() + timezone.timedelta(hours=4)).isoformat(),
        }, format='json')
        self.assertEqual(direct_res.status_code, 400)
        self.assertEqual(direct_res.json()['error']['code'], 'PROVIDER_SUSPENDED')

        # Pending direct booking accept & new open-request quote blocked while suspended
        pending_direct = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            type='DIRECT',
            problemDescription='Pending job created earlier',
            scheduledAt=timezone.now() + timezone.timedelta(hours=3),
            addressStreet='Road 5',
            addressCity='Dhaka',
            addressLat=23.81,
            addressLng=90.41,
            status=BookingStatus.PENDING,
        )
        open_req = Booking.objects.create(
            customer=self.customer,
            type=BookingType.OPEN_REQUEST,
            problemDescription='Open request while suspended',
            scheduledAt=timezone.now() + timezone.timedelta(hours=5),
            addressStreet='Road 6',
            addressCity='Dhaka',
            addressLat=23.81,
            addressLng=90.41,
            status=BookingStatus.PENDING,
        )
        ongoing_job = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            type='DIRECT',
            problemDescription='Ongoing job stays active',
            scheduledAt=timezone.now() + timezone.timedelta(hours=1),
            addressStreet='Road 7',
            addressCity='Dhaka',
            addressLat=23.81,
            addressLng=90.41,
            status=BookingStatus.ACCEPTED,
        )

        # Provider can still log in & view wallet & complete ongoing job & chat & receive online payout
        login_res = self.client.post('/api/auth/login', {
            'email': 'electrician_pay@test.com',
            'password': 'password123',
        }, format='json')
        self.assertEqual(login_res.status_code, 200)

        self.client.force_authenticate(user=self.electrician_user)
        wallet_res = self.client.get('/api/payments/earnings')
        self.assertEqual(wallet_res.status_code, 200)
        self.assertTrue(wallet_res.json()['data']['isSuspended'])
        self.assertEqual(wallet_res.json()['data']['commissionDue'], 510.0)
        self.assertEqual(wallet_res.json()['data']['minPayToReactivate'], 11.0)

        acc_blocked = self.client.patch(f'/api/bookings/{pending_direct.id}/status', {'status': 'ACCEPTED'}, format='json')
        self.assertEqual(acc_blocked.status_code, 403)
        self.assertEqual(acc_blocked.json()['error']['code'], 'PROVIDER_SUSPENDED')

        quote_blocked = self.client.post(f'/api/quotes/{open_req.id}', {'estimatedPrice': 500}, format='json')
        self.assertEqual(quote_blocked.status_code, 403)
        self.assertEqual(quote_blocked.json()['error']['code'], 'PROVIDER_SUSPENDED')

        # Ongoing job completion, chat, and online payout work normally
        self.assertEqual(self.client.post(f'/api/chat/{ongoing_job.id}', {'content': 'Finishing ongoing job'}, format='json').status_code, 201)
        self.assertEqual(self.client.patch(f'/api/bookings/{ongoing_job.id}/status', {'status': 'COMPLETED'}, format='json').status_code, 200)
        Invoice.objects.create(
            booking=ongoing_job,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=500.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=50.0,
            totalAmount=500.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_sandbox_sslcommerz(channel='Visa', booking=ongoing_job)

        # Suspended provider CANNOT withdraw online balance
        self.client.force_authenticate(user=self.electrician_user)
        wd_blocked = self.client.post(
            '/api/payments/withdraw',
            {'amount': 200, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_blocked.status_code, 403)
        self.assertEqual(wd_blocked.json()['error']['code'], 'PROVIDER_SUSPENDED')

        # Partial payment 20 via bKash sandbox reduces due from 510 to 490 (< 500) -> AUTO-REACTIVATED without admin approval!
        self.client.force_authenticate(user=self.electrician_user)
        pay_part = self.client.post('/api/payments/commission-due/pay', {'amount': 20, 'method': 'BKASH_SANDBOX'}, format='json')
        self.assertEqual(pay_part.status_code, 200)
        self.assertEqual(pay_part.json()['data']['remainingTotalDue'], 490.0)
        self.assertFalse(pay_part.json()['data']['isSuspended'])
        self.assertTrue(pay_part.json()['data']['reactivated'])
        self.assertIsNone(pay_part.json()['data']['dueGraceDeadline'])

        # Now due < 500 & reactivated -> withdrawal works immediately!
        wd_ok = self.client.post(
            '/api/payments/withdraw',
            {'amount': 200, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_ok.status_code, 201)
        self.assertEqual(wd_ok.json()['data']['withdrawal']['status'], 'COMPLETED')
        self.assertEqual(wd_ok.json()['data']['withdrawableBalance'], 250.0)

        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.assertIsNone(self.electrician_profile.suspendedAt)
        self.assertTrue(AuditLog.objects.filter(action='PROVIDER_AUTO_REACTIVATED', entityId=str(self.electrician_profile.id)).exists())
        self.assertTrue(Notification.objects.filter(user=self.electrician_user, title__icontains='Reactivated').exists())

        # Visible in search again & can accept + quote cleanly
        search_back = self.client.get('/api/search/?lat=23.8103&lng=90.4125&radius=25')
        self.assertEqual(len(search_back.json()['data']), 1)
        self.assertEqual(self.client.patch(f'/api/bookings/{pending_direct.id}/status', {'status': 'ACCEPTED'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/api/quotes/{open_req.id}', {'estimatedPrice': 600}, format='json').status_code, 201)

    @override_settings(COMMISSION_DUE_SUSPEND_LIMIT=500.0)
    def test_admin_waive_requires_reason_creates_audit_log_and_reactivates(self):
        from accounts.models import AuditLog

        admin_user = User.objects.create_user(
            email='admin_waive@test.com',
            password='Password@123!',
            name='Admin Waive',
            role='ADMIN',
        )
        self._issue_invoice(labor=5500.0, parts=0.0)
        self._pay_via_cash_and_ack(method='CASH', amount=5500.0)

        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        self.assertIsNotNone(self.electrician_profile.dueGraceDeadline)

        # Simulate 24h deadline passed -> admin commissions endpoint enforces grace expiry & shows provider suspended
        ElectricianProfile.objects.filter(id=self.electrician_profile.id).update(
            dueGraceDeadline=timezone.now() - timezone.timedelta(minutes=1)
        )

        self.client.force_authenticate(user=admin_user)
        comm = self.client.get('/api/admin/commissions').json()['data']
        self.electrician_profile.refresh_from_db()
        self.assertTrue(self.electrician_profile.isSuspended)
        self.assertEqual(len(comm['suspendedProviders']), 1)
        self.assertEqual(comm['suspendedProviders'][0]['dueAmount'], 550.0)
        ledger_id = comm['records'][0]['id']

        no_reason = self.client.post(f'/api/admin/commissions/{ledger_id}/waive', {}, format='json')
        self.assertEqual(no_reason.status_code, 400)
        self.assertEqual(no_reason.json()['error']['code'], 'REASON_REQUIRED')

        waive_res = self.client.post(f'/api/admin/commissions/{ledger_id}/waive', {'reason': 'Customer dispute goodwill adjustment'}, format='json')
        self.assertEqual(waive_res.status_code, 200)
        self.assertEqual(waive_res.json()['data']['status'], CommissionStatus.WAIVED)
        self.assertTrue(AuditLog.objects.filter(action='ADMIN_COMMISSION_WAIVED', entityId=str(ledger_id)).exists())

        self.electrician_profile.refresh_from_db()
        self.assertFalse(self.electrician_profile.isSuspended)
        comm_after = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(len(comm_after['suspendedProviders']), 0)
        self.assertEqual(comm_after['summary']['commissionDueCash'], 0.0)

    def test_pay_due_from_total_balance_and_personal_mobile_fallback_when_insufficient(self):
        # 1. With sufficient Total Balance (1200 cash -> due 120), WALLET_BALANCE deducts cleanly (1200 -> 1080)
        self._issue_invoice(labor=1200.0, parts=0.0)
        self._pay_via_cash_and_ack(method='CASH', amount=1200.0)

        with self.settings(DEBUG=True):
            self.client.force_authenticate(user=self.electrician_user)
            earn_before = self.client.get('/api/payments/earnings').json()['data']
            self.assertTrue(earn_before['canPayFromTotalBalance'])
            self.assertEqual(earn_before['walletShortfall'], 0.0)

            wallet_pay = self.client.post('/api/payments/commission-due/pay', {'method': 'WALLET_BALANCE'}, format='json')
            self.assertEqual(wallet_pay.status_code, 200)
            self.assertEqual(wallet_pay.json()['data']['source'], 'TOTAL_BALANCE')
            self.assertEqual(wallet_pay.json()['data']['totalBalance'], 1080.0)
            self.assertEqual(wallet_pay.json()['data']['remainingTotalDue'], 0.0)

            # 2. Simulate scenario where due (500) exceeds wallet contribution/balance (e.g. gross 200 with 500 due adjustment)
            b_short = Booking.objects.create(
                customer=self.customer,
                electrician=self.electrician_profile,
                problemDescription='Low balance shortfall cash test',
                scheduledAt=timezone.now(),
                addressStreet='Road 2, Banani',
                addressCity='Dhaka',
                addressLat=23.79,
                addressLng=90.40,
                customerPhone='01711223344',
                status=BookingStatus.COMPLETED,
            )
            inv_short = Invoice.objects.create(
                booking=b_short,
                electrician=self.electrician_profile,
                customer=self.customer,
                laborCost=200.0,
                partsCost=0.0,
                tax=0.0,
                platformFee=500.0,
                totalAmount=200.0,
                status=InvoiceStatus.PAID,
            )
            CommissionLedger.objects.create(
                booking=b_short,
                invoice=inv_short,
                electrician=self.electrician_profile,
                customer=self.customer,
                grossAmount=200.0,
                commissionRate=0.10,
                commissionAmount=500.0,
                netPayout=0.0,
                paymentMethod='COD',
                status=CommissionStatus.DUE,
            )
            # Clear prior balance effect cleanly or check walletShortfall: here totalBalance=1280 vs let's test partial shortfall via direct ledger update
            CommissionLedger.objects.filter(electrician=self.electrician_profile, status=CommissionStatus.SETTLED).delete()
            earn_short = self.client.get('/api/payments/earnings').json()['data']
            self.assertEqual(earn_short['totalBalance'], 200.0)
            self.assertEqual(earn_short['commissionDue'], 500.0)
            self.assertTrue(earn_short['graceActive'])
            self.assertIsNotNone(earn_short['dueGraceDeadline'])
            self.assertTrue(
                Notification.objects.filter(
                    user=self.electrician_user,
                    title__icontains='7 Days',
                    message__icontains='will be suspended',
                ).exists()
            )
            self.assertFalse(earn_short['canPayFromTotalBalance'])
            self.assertEqual(earn_short['walletShortfall'], 300.0)

            # Paying from WALLET_BALANCE when 200 < 500 fails cleanly with INSUFFICIENT_BALANCE
            blocked_res = self.client.post('/api/payments/commission-due/pay', {'method': 'WALLET_BALANCE'}, format='json')
            self.assertEqual(blocked_res.status_code, 400)
            self.assertEqual(blocked_res.json()['error']['code'], 'INSUFFICIENT_BALANCE')

            # Provider pays full 500 due from their personal bKash account instead -> succeeds cleanly without deducting Total Balance (200 stays 200)!
            mobile_res = self.client.post(
                '/api/payments/commission-due/pay',
                {'method': 'BKASH_SANDBOX', 'mobileAccount': '01711223344'},
                format='json',
            )
            self.assertEqual(mobile_res.status_code, 200)
            self.assertEqual(mobile_res.json()['data']['source'], 'PERSONAL_MOBILE_BANKING')
            self.assertEqual(mobile_res.json()['data']['paymentMethod'], 'bKash (Personal ••••3344)')
            self.assertEqual(mobile_res.json()['data']['remainingTotalDue'], 0.0)
            self.assertEqual(mobile_res.json()['data']['totalBalance'], 200.0)

            # Card sandbox payment pays due without deducting from Total Balance
            b_card = Booking.objects.create(
                customer=self.customer,
                electrician=self.electrician_profile,
                problemDescription='Card due payment test',
                scheduledAt=timezone.now(),
                addressStreet='Road 4, Banani',
                addressCity='Dhaka',
                addressLat=23.79,
                addressLng=90.40,
                customerPhone='01711223344',
                status=BookingStatus.COMPLETED,
            )
            inv_card = Invoice.objects.create(
                booking=b_card,
                electrician=self.electrician_profile,
                customer=self.customer,
                laborCost=500.0,
                partsCost=0.0,
                tax=0.0,
                platformFee=50.0,
                totalAmount=500.0,
                status=InvoiceStatus.PAID,
            )
            CommissionLedger.objects.create(
                booking=b_card,
                invoice=inv_card,
                electrician=self.electrician_profile,
                customer=self.customer,
                grossAmount=500.0,
                commissionRate=0.10,
                commissionAmount=50.0,
                netPayout=450.0,
                paymentMethod='COD',
                status=CommissionStatus.DUE,
            )
            card_res = self.client.post(
                '/api/payments/commission-due/pay',
                {'method': 'CARD_SANDBOX', 'cardBrand': 'Visa', 'cardLast4': '4242'},
                format='json',
            )
            self.assertEqual(card_res.status_code, 200)
            self.assertEqual(card_res.json()['data']['source'], 'CARD_OR_ONLINE')
            self.assertEqual(card_res.json()['data']['paymentMethod'], 'Card (Visa ••••4242)')
            self.assertEqual(card_res.json()['data']['remainingTotalDue'], 0.0)
            self.assertEqual(card_res.json()['data']['totalBalance'], 700.0)

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, WITHDRAWAL_REVIEW_THRESHOLD=5000.0)
    def test_online_mobile_banking_withdrawal_excludes_cash_and_needs_no_admin_approval(self):
        admin_user = User.objects.create_user(
            email='admin_wd@test.com',
            password='Password@123!',
            name='Admin Withdraw Check',
            role='ADMIN',
        )
        # 1. Online job 1200 -> net 1080 (withdrawable via Mobile Banking)
        self._issue_invoice(labor=1200.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        # 2. Cash job 1200 -> cash collected in hand (NOT withdrawable), due 120 (< 500 -> active)
        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Cash wiring check',
            scheduledAt=timezone.now(),
            addressStreet='Road 9, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_cash,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1200.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=120.0,
            totalAmount=1200.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=1200.0, booking=b_cash)

        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['withdrawableBalance'], 1080.0)
        self.assertEqual(earn['onlineNetEarned'], 1080.0)
        self.assertEqual(earn['cashNetEarned'], 1080.0)
        self.assertEqual(earn['cashGrossCollected'], 1200.0)
        self.assertEqual(earn['totalBalance'], 2280.0)
        self.assertTrue(earn['canWithdraw'])

        # Validation: non-MFS method, invalid phone, below min, and attempting to withdraw cash portion are rejected
        bad_method = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'BANK', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(bad_method.status_code, 400)
        self.assertEqual(bad_method.json()['error']['code'], 'INVALID_WITHDRAWAL_METHOD')

        bad_phone = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'BKASH', 'mobileAccount': '12345'},
            format='json',
        )
        self.assertEqual(bad_phone.status_code, 400)
        self.assertEqual(bad_phone.json()['error']['code'], 'INVALID_MOBILE_ACCOUNT')

        zero_amt = self.client.post(
            '/api/payments/withdraw',
            {'amount': 0, 'method': 'NAGAD', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(zero_amt.status_code, 400)
        self.assertEqual(zero_amt.json()['error']['code'], 'INVALID_AMOUNT')

        try_cash = self.client.post(
            '/api/payments/withdraw',
            {'amount': 1200, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(try_cash.status_code, 400)
        self.assertEqual(try_cash.json()['error']['code'], 'INSUFFICIENT_WITHDRAWABLE_BALANCE')

        # Valid instant withdrawal via Rocket (no admin approval needed)
        wd_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'ROCKET', 'mobileAccount': '01811223344'},
            format='json',
        )
        self.assertEqual(wd_res.status_code, 201)
        wd_data = wd_res.json()['data']
        self.assertEqual(wd_data['withdrawal']['status'], 'COMPLETED')
        self.assertEqual(wd_data['withdrawal']['method'], 'ROCKET')
        self.assertEqual(wd_data['withdrawal']['maskedAccount'], '••••3344')
        self.assertEqual(wd_data['withdrawableBalance'], 580.0)
        self.assertEqual(wd_data['totalBalance'], 1780.0)

        # History endpoint lists completed withdrawal; Admin commissions remain completely untouched
        hist_res = self.client.get('/api/payments/withdrawals')
        self.assertEqual(hist_res.status_code, 200)
        self.assertEqual(hist_res.json()['data']['withdrawableBalance'], 580.0)
        self.assertEqual(len(hist_res.json()['data']['withdrawals']), 1)

        self.client.force_authenticate(user=admin_user)
        adm_comm = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(adm_comm['onlineCommission'], 120.0)
        self.assertEqual(adm_comm['summary']['commissionDueCash'], 120.0)

    def test_no_commission_charged_on_parts_cost(self):
        # Labor 450 + Parts 550 = 1000 gross; 10% commission applies ONLY to labor (45), 0 on parts -> net 955
        self.client.force_authenticate(user=self.electrician_user)
        inv_res = self.client.post(
            f'/api/invoices/{self.booking.id}',
            {'laborCost': 450.0, 'partsCost': 550.0, 'notes': '90-day warranty'},
            format='json',
        )
        self.assertEqual(inv_res.status_code, 201)
        inv_data = inv_res.json()['data']
        self.assertEqual(float(inv_data['totalAmount']), 1000.0)
        self.assertEqual(float(inv_data['platformFee']), 45.0)
        self.assertEqual(float(inv_data['netPayout']), 955.0)

        self._pay_via_cash_and_ack(method='CASH', amount=1000.0)

        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['commissionDue'], 45.0)
        self.assertEqual(earn['cashNetEarned'], 955.0)
        self.assertEqual(earn['cashGrossCollected'], 1000.0)

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, DAILY_MAX_WITHDRAWAL_AMOUNT=10000)
    def test_pending_cash_list_and_large_withdrawal_admin_review(self):
        admin_user = User.objects.create_user(
            email='adm_wd_rev@test.com',
            password='Password@123!',
            name='Admin Reviewer',
            role='ADMIN',
        )
        # 1. Online job 7000 -> net 6300 (> 5000 review threshold)
        self._issue_invoice(labor=7000.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        # 2. Cash job pending provider acknowledgement
        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Pending cash visibility check',
            scheduledAt=timezone.now(),
            addressStreet='Road 2',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        inv_cash = Invoice.objects.create(
            booking=b_cash,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=500.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=50.0,
            totalAmount=500.0,
            status=InvoiceStatus.ISSUED,
        )
        self.client.force_authenticate(user=self.customer)
        cash_res = self.client.post(
            '/api/payments/',
            {'bookingId': str(b_cash.id), 'invoiceId': str(inv_cash.id), 'amount': 500.0, 'method': 'COD'},
            format='json',
        )
        self.assertEqual(cash_res.status_code, 201)

        # Provider requests > 5000 withdrawal -> enters PENDING admin review
        self.client.force_authenticate(user=self.electrician_user)
        wd_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 6000, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_res.status_code, 201)
        self.assertEqual(wd_res.json()['data']['withdrawal']['status'], 'PENDING')
        self.assertTrue(wd_res.json()['data']['needsAdminReview'])
        wd_id = wd_res.json()['data']['withdrawal']['id']

        # Admin sees pending cash payment + pending large withdrawal and approves it
        self.client.force_authenticate(user=admin_user)
        comm_data = self.client.get('/api/admin/commissions').json()['data']
        self.assertEqual(len(comm_data['pendingCashPayments']), 1)
        self.assertEqual(comm_data['pendingCashPayments'][0]['bookingNumber'], b_cash.bookingNumber)

        wd_list = self.client.get('/api/admin/withdrawals').json()['data']
        self.assertTrue(any(w['id'] == wd_id and w['status'] == 'PENDING' for w in wd_list['withdrawals']))
        approve_res = self.client.post(f'/api/admin/withdrawals/{wd_id}/review', {'action': 'APPROVE'}, format='json')
        self.assertEqual(approve_res.status_code, 200)
        self.assertEqual(approve_res.json()['data']['status'], 'COMPLETED')

    def _mock_urlopen_json(self, payload):
        class _Resp:
            def __init__(self, body):
                self._body = body

            def read(self):
                return self._body

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        return _Resp(json.dumps(payload).encode('utf-8'))

    def _sign_sslcommerz_ipn(self, params, store_passwd):
        verify_key = ','.join(sorted(params.keys()))
        hash_map = {k: str(v) for k, v in params.items()}
        hash_map['store_passwd'] = hashlib.md5(store_passwd.encode('utf-8')).hexdigest()
        query_str = '&'.join(f'{k}={hash_map[k]}' for k in sorted(hash_map.keys()))
        signed = dict(params)
        signed['verify_key'] = verify_key
        signed['verify_sign'] = hashlib.md5(query_str.encode('utf-8')).hexdigest()
        return signed

    @override_settings(
        SSLCOMMERZ_STORE_ID='teststore',
        SSLCOMMERZ_STORE_PASSWD='testpasswd123',
        SSLCOMMERZ_IS_LIVE=False,
        PUBLIC_BASE_URL='https://staging.voltfix.example',
        FRONTEND_URL='https://app.voltfix.example',
    )
    def test_real_sslcommerz_session_public_urls_and_risk_hold(self):
        inv = self._issue_invoice(labor=500.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)

        captured_reqs = []

        def fake_urlopen(req, timeout=15):
            if hasattr(req, 'full_url'):
                captured_reqs.append((req.full_url, req.data.decode('utf-8')))
                return self._mock_urlopen_json({
                    'status': 'SUCCESS',
                    'GatewayPageURL': 'https://sandbox.sslcommerz.com/EasyCheckOut/sess-abc',
                    'sessionkey': 'SESS-ABC-123',
                })
            # Validation API call with risk_level=1
            url = str(req)
            captured_reqs.append((url, ''))
            q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            return self._mock_urlopen_json({
                'status': 'VALID',
                'tran_id': payment_tran_id,
                'val_id': q['val_id'][0],
                'amount': '500.00',
                'currency': 'BDT',
                'card_type': 'VISA-SSL',
                'bank_tran_id': 'BANK-RISK-1',
                'risk_level': '1',
                'risk_title': 'High risk country BIN',
            })

        with patch('urllib.request.urlopen', side_effect=fake_urlopen):
            init_res = self.client.post(
                '/api/payments/sslcommerz/init',
                {'bookingId': str(self.booking.id)},
                format='json',
            )
            self.assertEqual(init_res.status_code, 200)
            init_data = init_res.json()['data']
            self.assertEqual(init_data['mode'], 'SANDBOX')
            self.assertEqual(init_data['gatewayUrl'], 'https://sandbox.sslcommerz.com/EasyCheckOut/sess-abc')
            payment_tran_id = init_data['tranId']

            init_url, init_body = captured_reqs[0]
            self.assertEqual(init_url, 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php')
            parsed_body = urllib.parse.parse_qs(init_body)
            self.assertEqual(parsed_body['store_name'][0], 'VoltFix')
            self.assertEqual(parsed_body['success_url'][0], 'https://staging.voltfix.example/api/payments/sslcommerz/success')
            self.assertEqual(parsed_body['ipn_url'][0], 'https://staging.voltfix.example/api/payments/sslcommerz/ipn')
            self.assertEqual(parsed_body['total_amount'][0], '500.00')
            self.assertEqual(parsed_body['currency'][0], 'BDT')

            # Success redirect returns risk_level=1 -> payment held in PENDING, invoice NOT marked PAID
            succ_res = self.client.post(
                '/api/payments/sslcommerz/success',
                {'tran_id': payment_tran_id, 'val_id': 'VAL-RISK-1', 'card_type': 'VISA-SSL', 'bank_tran_id': 'BANK-RISK-1'},
            )
            self.assertEqual(succ_res.status_code, 302)
            self.assertIn('paymentStatus=pending&review=risk', succ_res['Location'])

        payment = Payment.objects.get(transactionId=payment_tran_id)
        self.assertEqual(payment.status, PaymentStatus.PENDING)
        self.assertTrue(payment.metadata.get('heldForReview'))
        self.assertEqual(payment.metadata.get('riskLevel'), 1)
        inv.refresh_from_db()
        self.assertNotEqual(inv.status, InvoiceStatus.PAID)

    @override_settings(
        SSLCOMMERZ_STORE_ID='teststore',
        SSLCOMMERZ_STORE_PASSWD='testpasswd123',
        SSLCOMMERZ_IS_LIVE=True,
        DEBUG=True,
        ALLOW_SANDBOX_PAYMENTS=True,
    )
    def test_live_sslcommerz_ipn_idempotency_currency_check_query_and_refund(self):
        admin_user = User.objects.create_user(
            email='adm_ssl@test.com',
            password='Password@123!',
            name='Admin SSL',
            role='ADMIN',
        )
        self._issue_invoice(labor=600.0, parts=0.0)

        # Sandbox checkout is permanently 404 when SSLCOMMERZ_IS_LIVE=True even if DEBUG=True
        self.assertEqual(
            self.client.get('/api/payments/sslcommerz/sandbox-checkout?tran_id=ANY').status_code,
            404,
        )

        self.client.force_authenticate(user=self.customer)
        with patch(
            'urllib.request.urlopen',
            return_value=self._mock_urlopen_json({
                'status': 'SUCCESS',
                'GatewayPageURL': 'https://securepay.sslcommerz.com/EasyCheckOut/live-1',
            }),
        ) as mock_init:
            init_res = self.client.post(
                '/api/payments/sslcommerz/init',
                {'bookingId': str(self.booking.id)},
                format='json',
            )
            self.assertEqual(init_res.status_code, 200)
            self.assertEqual(init_res.json()['data']['mode'], 'LIVE')
            self.assertEqual(mock_init.call_args[0][0].full_url, 'https://securepay.sslcommerz.com/gwprocess/v4/api.php')
            tran_id = init_res.json()['data']['tranId']

        # Tampered IPN signature rejected
        bad_ipn = self.client.post('/api/payments/sslcommerz/ipn', {
            'tran_id': tran_id,
            'val_id': 'VAL-LIVE-1',
            'status': 'VALID',
            'store_id': 'teststore',
            'verify_key': 'tran_id,val_id,status',
            'verify_sign': 'deadbeef',
        })
        self.assertEqual(bad_ipn.status_code, 400)

        # Wrong currency from Validation API is rejected
        signed_ipn = self._sign_sslcommerz_ipn({
            'tran_id': tran_id,
            'val_id': 'VAL-LIVE-1',
            'status': 'VALID',
            'store_id': 'teststore',
            'card_type': 'BKASH-BKash',
            'bank_tran_id': 'BANK-LIVE-999',
        }, 'testpasswd123')
        with patch(
            'urllib.request.urlopen',
            return_value=self._mock_urlopen_json({
                'status': 'VALID',
                'tran_id': tran_id,
                'amount': '600.00',
                'currency': 'USD',
                'risk_level': '0',
            }),
        ):
            self.client.post('/api/payments/sslcommerz/ipn', signed_ipn)
        self.assertEqual(Payment.objects.get(transactionId=tran_id).status, PaymentStatus.PENDING)

        # Valid IPN settles payment cleanly without customer browser redirect; duplicate IPN is idempotent
        with patch(
            'urllib.request.urlopen',
            return_value=self._mock_urlopen_json({
                'status': 'VALID',
                'tran_id': tran_id,
                'amount': '600.00',
                'currency': 'BDT',
                'card_type': 'BKASH-BKash',
                'bank_tran_id': 'BANK-LIVE-999',
                'risk_level': '0',
            }),
        ):
            ipn1 = self.client.post('/api/payments/sslcommerz/ipn', signed_ipn)
            ipn2 = self.client.post('/api/payments/sslcommerz/ipn', signed_ipn)
        self.assertEqual(ipn1.status_code, 200)
        self.assertEqual(ipn2.status_code, 200)
        self.assertEqual(CommissionLedger.objects.filter(booking=self.booking).count(), 1)

        payment = Payment.objects.get(transactionId=tran_id)
        self.assertEqual(payment.status, PaymentStatus.COMPLETED)
        self.assertEqual(payment.metadata.get('bankTranId'), 'BANK-LIVE-999')

        # Transaction status query works
        with patch(
            'urllib.request.urlopen',
            return_value=self._mock_urlopen_json({
                'APIConnect': 'DONE',
                'no_of_trans_found': 1,
                'element': [{
                    'status': 'VALIDATED',
                    'val_id': 'VAL-LIVE-1',
                    'bank_tran_id': 'BANK-LIVE-999',
                    'card_type': 'BKASH-BKash',
                    'amount': '600.00',
                    'currency': 'BDT',
                    'risk_level': '0',
                }],
            }),
        ):
            q_res = self.client.get(f'/api/payments/{payment.id}/query-status')
            self.assertEqual(q_res.status_code, 200)
            self.assertEqual(q_res.json()['data']['gateway']['status'], 'VALIDATED')

        # Admin refund hits gateway refund API and reverses commission ledger
        self.client.force_authenticate(user=admin_user)
        with patch(
            'urllib.request.urlopen',
            return_value=self._mock_urlopen_json({
                'APIConnect': 'DONE',
                'status': 'success',
                'refund_ref_id': 'SSL-RFD-777',
            }),
        ) as mock_refund:
            rfd_res = self.client.post(
                f'/api/payments/{payment.id}/refund',
                {'remarks': 'Dispute upheld'},
                format='json',
            )
            self.assertEqual(rfd_res.status_code, 200)
            self.assertEqual(rfd_res.json()['data']['refund']['refundRefId'], 'SSL-RFD-777')
            self.assertIn('bank_tran_id=BANK-LIVE-999', mock_refund.call_args[0][0])

        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.REFUNDED)
        self.assertEqual(
            CommissionLedger.objects.get(booking=self.booking).status,
            CommissionStatus.REVERSED,
        )

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True)
    def test_withdrawal_kyc_guard_dispute_hold_auto_due_netting_and_admin_trx_id(self):
        from reviews.models import Dispute, DisputeStatus

        admin_user = User.objects.create_user(
            email='adm_wd_saf@test.com',
            password='Password@123!',
            name='Admin Payout Guard',
            role='ADMIN',
        )

        # 1. Online job #1: 1000 -> net 900 (will have an OPEN dispute -> held)
        self._issue_invoice(labor=1000.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        # 2. Online job #2: 1000 -> net 900 (clean, withdrawable)
        b_clean = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Clean online job',
            scheduledAt=timezone.now(),
            addressStreet='Road 5',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_clean,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1000.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=100.0,
            totalAmount=1000.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_sandbox_sslcommerz(channel='Nagad', booking=b_clean)

        # 3. Cash job #3: 1100 (1000 labor, 100 parts -> commission 100, cash net 1000)
        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Cash job with parts',
            scheduledAt=timezone.now(),
            addressStreet='Road 6',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_cash,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1000.0,
            partsCost=100.0,
            tax=0.0,
            platformFee=100.0,
            totalAmount=1100.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=1100.0, booking=b_cash)

        # Open dispute on online job #1 locks 900 out of 1800 online net
        dispute = Dispute.objects.create(
            booking=self.booking,
            raisedBy=self.customer,
            reason='Outlet sparking after repair',
            status=DisputeStatus.OPEN,
        )

        # Check netWalletBalance matches cashNet + onlineNet (1000 + 1800 = 2800) while dispute locks 900
        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['cashNetEarned'], 1000.0)
        self.assertEqual(earn['onlineNetEarned'], 1800.0)
        self.assertEqual(earn['netWalletBalance'], 2800.0)
        self.assertEqual(earn['disputeLockedAmount'], 900.0)
        self.assertEqual(earn['withdrawableBalance'], 900.0)
        self.assertEqual(earn['commissionDue'], 100.0)

        # Unverified provider blocked by KYC check
        self.electrician_profile.verificationStatus = 'PENDING'
        self.electrician_profile.save(update_fields=['verificationStatus'])
        kyc_block = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(kyc_block.status_code, 403)
        self.assertEqual(kyc_block.json()['error']['code'], 'KYC_NOT_VERIFIED')

        self.electrician_profile.verificationStatus = 'APPROVED'
        self.electrician_profile.save(update_fields=['verificationStatus'])

        # Trying to withdraw held dispute funds (> 900) fails with DISPUTE_HOLD
        hold_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 1200, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(hold_res.status_code, 400)
        self.assertEqual(hold_res.json()['error']['code'], 'DISPUTE_HOLD')

        # Withdraw 500 with autoNetDue=True -> settles 100 due + pays 400 net (WITHDRAWAL_REVIEW_THRESHOLD=0 -> PENDING)
        with override_settings(WITHDRAWAL_REVIEW_THRESHOLD=0):
            wd_res = self.client.post(
                '/api/payments/withdraw',
                {'amount': 500, 'method': 'NAGAD', 'mobileAccount': '01711223344', 'autoNetDue': True},
                format='json',
            )
            self.assertEqual(wd_res.status_code, 201)
            wd_data = wd_res.json()['data']
            self.assertTrue(wd_data['needsAdminReview'])
            self.assertEqual(wd_data['withdrawal']['status'], 'PENDING')
            self.assertEqual(wd_data['withdrawal']['amount'], 400.0)
            self.assertEqual(wd_data['withdrawal']['nettedDueAmount'], 100.0)
            self.assertEqual(wd_data['remainingDue'], 0.0)
            self.assertEqual(wd_data['withdrawableBalance'], 400.0)

        # Admin approves with Payout TrxID
        wd_id = wd_data['withdrawal']['id']
        self.client.force_authenticate(user=admin_user)
        app_res = self.client.post(
            f'/api/admin/withdrawals/{wd_id}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'NAGAD-TRX-8899'},
            format='json',
        )
        self.assertEqual(app_res.status_code, 200)
        self.assertEqual(app_res.json()['data']['status'], 'COMPLETED')
        self.assertEqual(app_res.json()['data']['payoutTransactionId'], 'NAGAD-TRX-8899')

        # Closing dispute (REJECTED) unlocks the held 900 -> withdrawable becomes 400 + 900 = 1300
        dispute.status = DisputeStatus.REJECTED
        dispute.save(update_fields=['status'])
        self.client.force_authenticate(user=self.electrician_user)
        earn_after = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_after['disputeLockedAmount'], 0.0)
        self.assertEqual(earn_after['withdrawableBalance'], 1300.0)
        self.assertEqual(earn_after['netWalletBalance'], 2300.0)

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, WITHDRAWAL_REVIEW_THRESHOLD=0)
    def test_withdrawal_default_threshold_zero_always_pending_and_reject_returns_balance(self):
        admin_user = User.objects.create_user(
            email='adm_wd_zero@test.com',
            password='Password@123!',
            name='Admin Zero Threshold',
            role='ADMIN',
        )
        # Online job 1000 -> net 900
        self._issue_invoice(labor=1000.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        # Even small ৳200 withdrawal MUST be PENDING (no instant COMPLETED) and hold balance
        self.client.force_authenticate(user=self.electrician_user)
        wd_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 200, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_res.status_code, 201)
        wd_data = wd_res.json()['data']
        self.assertTrue(wd_data['needsAdminReview'])
        self.assertEqual(wd_data['withdrawal']['status'], 'PENDING')
        self.assertEqual(wd_data['withdrawableBalance'], 700.0)
        wd_id = wd_data['withdrawal']['id']

        # Rejecting returns ৳200 cleanly to withdrawableBalance (back to 900)
        self.client.force_authenticate(user=admin_user)
        rej_res = self.client.post(
            f'/api/admin/withdrawals/{wd_id}/review',
            {'action': 'REJECT', 'reason': 'Wrong account holder'},
            format='json',
        )
        self.assertEqual(rej_res.status_code, 200)
        self.assertEqual(rej_res.json()['data']['status'], 'FAILED')

        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['withdrawableBalance'], 900.0)

        # Second request goes PENDING -> Admin approves via payout_service.send() with TrxID
        wd_res2 = self.client.post(
            '/api/payments/withdraw',
            {'amount': 300, 'method': 'ROCKET', 'mobileAccount': '01811223344'},
            format='json',
        )
        self.assertEqual(wd_res2.status_code, 201)
        wd_id2 = wd_res2.json()['data']['withdrawal']['id']
        self.assertEqual(wd_res2.json()['data']['withdrawal']['status'], 'PENDING')

        self.client.force_authenticate(user=admin_user)
        app_res = self.client.post(
            f'/api/admin/withdrawals/{wd_id2}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'RKT-PAY-4455'},
            format='json',
        )
        self.assertEqual(app_res.status_code, 200)
        self.assertEqual(app_res.json()['data']['status'], 'COMPLETED')
        self.assertEqual(app_res.json()['data']['payoutTransactionId'], 'RKT-PAY-4455')

    def test_650_cash_booking_commission_labor_only_vs_with_parts(self):
        from invoices.views import calculate_commission_split

        # Legacy/unspecified laborCost=0 on ৳650 total should still take 10% (৳65), not ৳0
        self.assertEqual(calculate_commission_split(650.0, parts_cost=0.0, labor_cost=0.0)[1], 65.0)

        # Case A: ৳650 cash job with all labor (partsCost=0) -> 10% commission = ৳65
        self._issue_invoice(labor=650.0, parts=0.0)
        self._pay_via_cash_and_ack(method='CASH', amount=650.0)
        entry_a = CommissionLedger.objects.get(booking=self.booking)
        self.assertEqual(entry_a.grossAmount, 650.0)
        self.assertEqual(entry_a.commissionAmount, 65.0)
        self.assertEqual(entry_a.netPayout, 585.0)

        # Case B: ৳650 cash job with ৳450 labor + ৳200 parts -> 0% on parts, 10% on ৳450 labor = ৳45
        b_parts = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='650 job with 200 parts',
            scheduledAt=timezone.now(),
            addressStreet='Road 12',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_parts,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=450.0,
            partsCost=200.0,
            tax=0.0,
            platformFee=45.0,
            totalAmount=650.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=650.0, booking=b_parts)
        entry_b = CommissionLedger.objects.get(booking=b_parts)
        self.assertEqual(entry_b.grossAmount, 650.0)
        self.assertEqual(entry_b.commissionAmount, 45.0)
        self.assertEqual(entry_b.netPayout, 605.0)

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, WITHDRAWAL_REVIEW_THRESHOLD=0)
    def test_total_withdrawn_and_count_exclude_pending_and_rejected_until_approved(self):
        admin_user = User.objects.create_user(
            email='adm_twd@test.com',
            password='Password@123!',
            name='Admin Total Withdrawn',
            role='ADMIN',
        )
        # Online job 4000 -> net 3600
        self._issue_invoice(labor=4000.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        # 1. Request 2919 -> PENDING (not counted in withdrawnTotal yet), admin approves -> COMPLETED
        self.client.force_authenticate(user=self.electrician_user)
        wd1_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 2919, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd1_res.status_code, 201)
        self.assertEqual(wd1_res.json()['data']['withdrawnTotal'], 0.0)
        self.assertEqual(wd1_res.json()['data']['completedWithdrawalCount'], 0)
        wd1_id = wd1_res.json()['data']['withdrawal']['id']

        self.client.force_authenticate(user=admin_user)
        self.client.post(
            f'/api/admin/withdrawals/{wd1_id}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'BKX-1'},
            format='json',
        )

        # 2. Request 405 -> PENDING: Total Withdrawn MUST stay 2919 (not 3324!), count stays 1, withdrawable holds 405
        self.client.force_authenticate(user=self.electrician_user)
        wd2_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 405, 'method': 'NAGAD', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd2_res.status_code, 201)
        self.assertEqual(wd2_res.json()['data']['withdrawal']['status'], 'PENDING')
        self.assertEqual(wd2_res.json()['data']['withdrawnTotal'], 2919.0)
        self.assertEqual(wd2_res.json()['data']['completedWithdrawalCount'], 1)
        self.assertEqual(wd2_res.json()['data']['pendingWithdrawalTotal'], 405.0)
        self.assertEqual(wd2_res.json()['data']['withdrawableBalance'], 276.0)

        earn_pending = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_pending['withdrawnTotal'], 2919.0)
        self.assertEqual(earn_pending['completedWithdrawalCount'], 1)
        self.assertEqual(earn_pending['withdrawableBalance'], 276.0)

        list_pending = self.client.get('/api/payments/withdrawals').json()['data']
        self.assertEqual(list_pending['withdrawnTotal'], 2919.0)
        self.assertEqual(list_pending['completedWithdrawalCount'], 1)
        wd2_id = wd2_res.json()['data']['withdrawal']['id']

        # 3. Admin approves wd2 -> Total Withdrawn becomes 3324 (2919 + 405), count becomes 2
        self.client.force_authenticate(user=admin_user)
        app2 = self.client.post(
            f'/api/admin/withdrawals/{wd2_id}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'NGD-2'},
            format='json',
        )
        self.assertEqual(app2.status_code, 200)

        self.client.force_authenticate(user=self.electrician_user)
        earn_after_approve = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_after_approve['withdrawnTotal'], 3324.0)
        self.assertEqual(earn_after_approve['completedWithdrawalCount'], 2)
        self.assertEqual(earn_after_approve['pendingWithdrawalTotal'], 0.0)

        # 4. Rejected withdrawal NEVER adds to withdrawnTotal or completedWithdrawalCount and returns balance
        wd3_res = self.client.post(
            '/api/payments/withdraw',
            {'amount': 200, 'method': 'ROCKET', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd3_res.status_code, 201)
        wd3_id = wd3_res.json()['data']['withdrawal']['id']
        self.client.force_authenticate(user=admin_user)
        self.client.post(f'/api/admin/withdrawals/{wd3_id}/review', {'action': 'REJECT', 'reason': 'Bad account'}, format='json')

        self.client.force_authenticate(user=self.electrician_user)
        earn_after_reject = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_after_reject['withdrawnTotal'], 3324.0)
        self.assertEqual(earn_after_reject['completedWithdrawalCount'], 2)
        self.assertEqual(earn_after_reject['withdrawableBalance'], 276.0)

    @override_settings(
        SSLCOMMERZ_STORE_ID='teststore',
        SSLCOMMERZ_STORE_PASSWD='testpasswd123',
        SSLCOMMERZ_IS_LIVE=False,
        PUBLIC_BASE_URL='',
        FRONTEND_URL='http://localhost:5173',
        ALLOWED_HOSTS=['localhost', '127.0.0.1', '192.168.22.23', 'testserver'],
        DEBUG=False,
    )
    def test_sslcommerz_lan_proxy_origin_callbacks_and_debug_false_404(self):
        inv = self._issue_invoice(labor=850.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)

        captured_reqs = []

        def fake_urlopen(req, timeout=15):
            if hasattr(req, 'full_url'):
                captured_reqs.append((req.full_url, req.data.decode('utf-8')))
                return self._mock_urlopen_json({
                    'status': 'SUCCESS',
                    'GatewayPageURL': 'https://sandbox.sslcommerz.com/EasyCheckOut/lan-sess',
                })
            url = str(req)
            q = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            return self._mock_urlopen_json({
                'status': 'VALID',
                'tran_id': payment_tran_id,
                'val_id': q['val_id'][0],
                'amount': '850.00',
                'currency': 'BDT',
                'card_type': 'VISA-City Bank',
                'bank_tran_id': 'BANK-LAN-1',
                'risk_level': '0',
            })

        with patch('urllib.request.urlopen', side_effect=fake_urlopen):
            init_res = self.client.post(
                '/api/payments/sslcommerz/init',
                {'bookingId': str(self.booking.id)},
                format='json',
                HTTP_HOST='127.0.0.1:8000',
                HTTP_ORIGIN='https://192.168.22.23:5173',
            )
            self.assertEqual(init_res.status_code, 200)
            payment_tran_id = init_res.json()['data']['tranId']

            parsed_body = urllib.parse.parse_qs(captured_reqs[0][1])
            self.assertEqual(parsed_body['success_url'][0], 'https://192.168.22.23:5173/api/payments/sslcommerz/success')
            self.assertEqual(parsed_body['fail_url'][0], 'https://192.168.22.23:5173/api/payments/sslcommerz/fail')
            self.assertEqual(parsed_body['cancel_url'][0], 'https://192.168.22.23:5173/api/payments/sslcommerz/cancel')

            succ_res = self.client.post(
                '/api/payments/sslcommerz/success',
                {'tran_id': payment_tran_id, 'val_id': 'VAL-LAN-1', 'card_type': 'VISA-City Bank', 'bank_tran_id': 'BANK-LAN-1'},
                HTTP_HOST='127.0.0.1:8000',
            )
            self.assertEqual(succ_res.status_code, 302)
            self.assertTrue(succ_res['Location'].startswith(f'https://192.168.22.23:5173/bookings/{self.booking.id}?paymentStatus=success'))

        inv.refresh_from_db()
        self.assertEqual(inv.status, InvoiceStatus.PAID)

        # DEBUG=False returns clean JSON 404 without Django route table disclosure
        not_found = self.client.get('/api/unknown-route-probe-404')
        self.assertEqual(not_found.status_code, 404)
        self.assertNotIn('Using the URLconf', not_found.content.decode('utf-8'))
        self.assertEqual(not_found.json()['error']['code'], 'NOT_FOUND')

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, WITHDRAWAL_REVIEW_THRESHOLD=0)
    def test_online_withdraw_rules_min_zero_daily_max_5000_and_single_pending_lock(self):
        from datetime import timedelta
        admin_user = User.objects.create_user(
            email='adm_rules@test.com',
            password='Password@123!',
            name='Admin Rules',
            role='ADMIN',
        )
        # Seed ৳10,000 online invoice -> net ৳9,000 withdrawable, plus a ৳1,000 cash job (cash stays in hand)
        self._issue_invoice(labor=10000.0, parts=0.0)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Cash job unaffected',
            scheduledAt=timezone.now(),
            addressStreet='Road 5',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        Invoice.objects.create(
            booking=b_cash,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=1000.0,
            partsCost=0.0,
            tax=0.0,
            platformFee=100.0,
            totalAmount=1000.0,
            status=InvoiceStatus.ISSUED,
        )
        self._pay_via_cash_and_ack(method='CASH', amount=1000.0, booking=b_cash)

        self.client.force_authenticate(user=self.electrician_user)
        earn = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn['minWithdrawalAmount'], 0.0)
        self.assertEqual(earn['dailyMaxWithdrawalAmount'], 5000.0)
        self.assertEqual(earn['dailyRemainingWithdrawal'], 5000.0)
        self.assertFalse(earn['hasPendingWithdrawal'])
        self.assertEqual(earn['cashGrossCollected'], 1000.0)

        # RULE 1: Minimum online withdraw is 0 -> ৳0 fails, small ৳25 succeeds
        bad_zero = self.client.post(
            '/api/payments/withdraw',
            {'amount': 0, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(bad_zero.status_code, 400)
        self.assertEqual(bad_zero.json()['error']['code'], 'INVALID_AMOUNT')

        wd1 = self.client.post(
            '/api/payments/withdraw',
            {'amount': 25, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd1.status_code, 201)
        wd1_id = wd1.json()['data']['withdrawal']['id']
        self.assertEqual(wd1.json()['data']['withdrawal']['status'], 'PENDING')

        # RULE 3: While a PENDING online request exists, a second request MUST be blocked
        earn_pending = self.client.get('/api/payments/earnings').json()['data']
        self.assertTrue(earn_pending['hasPendingWithdrawal'])
        self.assertFalse(earn_pending['canWithdraw'])
        self.assertEqual(earn_pending['withdrawBlockedReason'], 'PENDING_WITHDRAWAL_EXISTS')

        blocked_dup = self.client.post(
            '/api/payments/withdraw',
            {'amount': 100, 'method': 'NAGAD', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(blocked_dup.status_code, 400)
        self.assertEqual(blocked_dup.json()['error']['code'], 'PENDING_WITHDRAWAL_EXISTS')

        # Admin rejects wd1 -> rejected does NOT block new request and does NOT consume daily ৳5,000 cap
        self.client.force_authenticate(user=admin_user)
        self.client.post(f'/api/admin/withdrawals/{wd1_id}/review', {'action': 'REJECT', 'reason': 'Retry'}, format='json')

        self.client.force_authenticate(user=self.electrician_user)
        wd2 = self.client.post(
            '/api/payments/withdraw',
            {'amount': 2000, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd2.status_code, 201)
        wd2_id = wd2.json()['data']['withdrawal']['id']

        # RULE 2: Daily max is ৳5,000 combined (pending + paid today)
        # Approve wd2 (2000 paid today -> 3000 left today)
        self.client.force_authenticate(user=admin_user)
        self.client.post(
            f'/api/admin/withdrawals/{wd2_id}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'TRX-DAY-1'},
            format='json',
        )

        self.client.force_authenticate(user=self.electrician_user)
        earn_mid = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_mid['dailyWithdrawnToday'], 2000.0)
        self.assertEqual(earn_mid['dailyRemainingWithdrawal'], 3000.0)
        self.assertTrue(earn_mid['canWithdraw'])

        # Request 3500 (> 3000 left today) -> blocked by daily cap
        over_cap = self.client.post(
            '/api/payments/withdraw',
            {'amount': 3500, 'method': 'ROCKET', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(over_cap.status_code, 400)
        self.assertEqual(over_cap.json()['error']['code'], 'DAILY_WITHDRAWAL_LIMIT_EXCEEDED')
        self.assertIn('3,000', over_cap.json()['error']['message'])

        # Exact remaining 3000 succeeds -> PENDING (2000 paid + 3000 pending = 5000 today)
        wd3 = self.client.post(
            '/api/payments/withdraw',
            {'amount': 3000, 'method': 'NAGAD', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd3.status_code, 201)
        wd3_id = wd3.json()['data']['withdrawal']['id']

        # Approve wd3 -> dailyWithdrawnToday = 5000, dailyRemainingWithdrawal = 0, canWithdraw = False
        self.client.force_authenticate(user=admin_user)
        self.client.post(
            f'/api/admin/withdrawals/{wd3_id}/review',
            {'action': 'APPROVE', 'payoutTransactionId': 'TRX-DAY-2'},
            format='json',
        )

        self.client.force_authenticate(user=self.electrician_user)
        earn_full = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_full['dailyWithdrawnToday'], 5000.0)
        self.assertEqual(earn_full['dailyRemainingWithdrawal'], 0.0)
        self.assertFalse(earn_full['canWithdraw'])
        self.assertEqual(earn_full['withdrawBlockedReason'], 'DAILY_LIMIT_REACHED')

        at_cap = self.client.post(
            '/api/payments/withdraw',
            {'amount': 1, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(at_cap.status_code, 400)
        self.assertEqual(at_cap.json()['error']['code'], 'DAILY_WITHDRAWAL_LIMIT_EXCEEDED')

        # Yesterday's withdrawals do NOT count against today's ৳5,000 limit
        from invoices.models import WithdrawalRequest
        WithdrawalRequest.objects.filter(id__in=[wd2_id, wd3_id]).update(
            createdAt=timezone.now() - timedelta(days=1)
        )
        earn_next_day = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_next_day['dailyWithdrawnToday'], 0.0)
        self.assertEqual(earn_next_day['dailyRemainingWithdrawal'], 5000.0)
        self.assertTrue(earn_next_day['canWithdraw'])

        # Cash-in-hand earnings remain unchanged
        self.assertEqual(earn_next_day['cashGrossCollected'], 1000.0)
        self.assertEqual(earn_next_day['commissionDue'], 100.0)

    @override_settings(ALLOW_SANDBOX_PAYMENTS=True, WITHDRAWAL_REVIEW_THRESHOLD=0)
    def test_admin_system_settings_persistence_permissions_and_dynamic_enforcement(self):
        admin_user = User.objects.create_user(
            email='adm_sysset@test.com',
            password='Password@123!',
            name='Admin System Settings',
            role='ADMIN',
        )

        # Only Admin can view or modify system settings
        for non_admin in (self.customer, self.electrician_user):
            self.client.force_authenticate(user=non_admin)
            self.assertEqual(self.client.get('/api/admin/settings').status_code, 403)
            self.assertEqual(
                self.client.patch('/api/admin/settings', {'commissionPercentage': 25}, format='json').status_code,
                403,
            )

        self.client.force_authenticate(user=admin_user)
        get_res = self.client.get('/api/admin/settings')
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()['data']['commissionPercentage'], 10.0)
        self.assertEqual(get_res.json()['data']['minOnlineWithdraw'], 0.0)
        self.assertEqual(get_res.json()['data']['dailyMaxOnlineWithdraw'], 5000.0)
        self.assertTrue(get_res.json()['data']['blockMultiplePendingWithdrawals'])
        self.assertEqual(get_res.json()['data']['commissionDueLimit'], 500.0)
        self.assertEqual(get_res.json()['data']['dueGraceHours'], 168.0)

        # Validation rejects out-of-range commission / min > max / negative values
        self.assertEqual(
            self.client.patch('/api/admin/settings', {'commissionPercentage': 120}, format='json').status_code,
            400,
        )
        self.assertEqual(
            self.client.patch(
                '/api/admin/settings',
                {'minOnlineWithdraw': 600, 'dailyMaxOnlineWithdraw': 400},
                format='json',
            ).status_code,
            400,
        )

        # Booking 1 (issued + paid at 10%) and Booking 2 (issued at 10% BEFORE setting change) via real API
        self.client.force_authenticate(user=self.electrician_user)
        inv1_res = self.client.post(
            f'/api/invoices/{self.booking.id}',
            {'laborCost': 1000.0, 'partsCost': 0.0, 'notes': 'Rate 10%'},
            format='json',
        )
        self.assertEqual(inv1_res.status_code, 201)
        self.assertEqual(inv1_res.json()['data']['platformFee'], 100.0)
        self.assertEqual(inv1_res.json()['data']['commissionRate'], 0.10)
        inv1 = Invoice.objects.get(booking=self.booking)
        self._pay_via_sandbox_sslcommerz(channel='bKash')

        b2 = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='Issued before rate change',
            scheduledAt=timezone.now(),
            addressStreet='Road 2',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        self.client.force_authenticate(user=self.electrician_user)
        inv2_res = self.client.post(
            f'/api/invoices/{b2.id}',
            {'laborCost': 1000.0, 'partsCost': 0.0, 'notes': 'Locked at 10%'},
            format='json',
        )
        self.assertEqual(inv2_res.status_code, 201)
        self.assertEqual(inv2_res.json()['data']['platformFee'], 100.0)
        inv2 = Invoice.objects.get(booking=b2)

        # Admin updates all rules in DB
        self.client.force_authenticate(user=admin_user)
        upd_res = self.client.patch(
            '/api/admin/settings',
            {
                'commissionPercentage': 15,
                'minOnlineWithdraw': 50,
                'dailyMaxOnlineWithdraw': 2000,
                'blockMultiplePendingWithdrawals': False,
                'commissionDueLimit': 300,
                'dueGraceHours': 48,
            },
            format='json',
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()['data']['commissionPercentage'], 15.0)
        self.assertFalse(upd_res.json()['data']['blockMultiplePendingWithdrawals'])

        # Old invoice #1 and already-issued invoice #2 keep their original 10% calculation untouched!
        inv1.refresh_from_db()
        inv2.refresh_from_db()
        self.assertEqual(inv1.platformFee, 100.0)
        self.assertEqual(inv2.platformFee, 100.0)
        ledger1 = CommissionLedger.objects.get(booking=self.booking)
        self.assertEqual(ledger1.commissionAmount, 100.0)
        self.assertEqual(ledger1.commissionRate, 0.10)

        self._pay_via_sandbox_sslcommerz(channel='Nagad', booking=b2)
        ledger2 = CommissionLedger.objects.get(booking=b2)
        self.assertEqual(ledger2.commissionAmount, 100.0)
        self.assertEqual(ledger2.commissionRate, 0.10)

        # New booking #3 issued AFTER settings update uses the new 15% commission rate (৳150 on ৳1000)
        b3 = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='New booking at 15% rate',
            scheduledAt=timezone.now(),
            addressStreet='Road 3',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        self.client.force_authenticate(user=self.electrician_user)
        inv3_res = self.client.post(
            f'/api/invoices/{b3.id}',
            {'laborCost': 1000.0, 'partsCost': 0.0, 'notes': 'Rate 15%'},
            format='json',
        )
        self.assertEqual(inv3_res.status_code, 201)
        self.assertEqual(inv3_res.json()['data']['platformFee'], 150.0)
        self.assertEqual(inv3_res.json()['data']['commissionRate'], 0.15)
        self._pay_via_sandbox_sslcommerz(channel='bKash', booking=b3)
        ledger3 = CommissionLedger.objects.get(booking=b3)
        self.assertEqual(ledger3.commissionAmount, 150.0)
        self.assertEqual(ledger3.commissionRate, 0.15)
        self.assertEqual(ledger3.netPayout, 850.0)

        # Withdrawal rules dynamically reflect DB settings: min=50, dailyMax=2000, blockMultiplePending=False
        self.client.force_authenticate(user=self.electrician_user)
        below_new_min = self.client.post(
            '/api/payments/withdraw',
            {'amount': 40, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(below_new_min.status_code, 400)
        self.assertEqual(below_new_min.json()['error']['code'], 'BELOW_MINIMUM_WITHDRAWAL')

        # Multiple simultaneous PENDING requests succeed because blockMultiplePendingWithdrawals=False
        wd_a = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'BKASH', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_a.status_code, 201)
        wd_b = self.client.post(
            '/api/payments/withdraw',
            {'amount': 500, 'method': 'NAGAD', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(wd_b.status_code, 201)

        # Exceeding new daily max 2000 (500 + 500 + 1100 = 2100 > 2000) is blocked
        over_new_daily = self.client.post(
            '/api/payments/withdraw',
            {'amount': 1100, 'method': 'ROCKET', 'mobileAccount': '01711223344'},
            format='json',
        )
        self.assertEqual(over_new_daily.status_code, 400)
        self.assertEqual(over_new_daily.json()['error']['code'], 'DAILY_WITHDRAWAL_LIMIT_EXCEEDED')

        # New cash booking crossing new 300 due limit starts ~48-hour grace period dynamically
        b_cash = Booking.objects.create(
            customer=self.customer,
            electrician=self.electrician_profile,
            problemDescription='New cash job for due limit 300 + grace 48h',
            scheduledAt=timezone.now(),
            addressStreet='Road 4',
            addressCity='Dhaka',
            addressLat=23.79,
            addressLng=90.40,
            customerPhone='01711223344',
            status=BookingStatus.COMPLETED,
        )
        self.client.force_authenticate(user=self.electrician_user)
        inv_cash_res = self.client.post(
            f'/api/invoices/{b_cash.id}',
            {'laborCost': 2000.0, 'partsCost': 0.0, 'notes': 'Cash 15%'},
            format='json',
        )
        self.assertEqual(inv_cash_res.status_code, 201)
        self._pay_via_cash_and_ack(method='CASH', amount=2000.0, booking=b_cash)

        earn_after = self.client.get('/api/payments/earnings').json()['data']
        self.assertEqual(earn_after['commissionRate'], 0.15)
        self.assertEqual(earn_after['commissionDue'], 300.0)
        self.assertEqual(earn_after['commissionDueLimit'], 300.0)
        self.assertEqual(earn_after['dueGraceHours'], 48.0)
        self.assertTrue(earn_after['graceActive'])
        self.assertFalse(earn_after['isSuspended'])
        self.assertEqual(earn_after['cashGrossCollected'], 2000.0)
