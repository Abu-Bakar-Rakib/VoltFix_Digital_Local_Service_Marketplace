import re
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
            role='ELECTRICIAN',
            phone='01811223344'
        )
        self.electrician_profile = ElectricianProfile.objects.create(
            user=self.electrician_user,
            hourlyRate=350.0,
            city='Dhaka'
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
        commission = float(round(gross * 0.10))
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
        other_user = User.objects.create_user(email='stranger_ack@test.com', password='Password@123', name='Other', role='ELECTRICIAN')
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
        self.assertEqual(payload['platformFee'], 65.0)
        self.assertEqual(payload['totalAmount'], 650.0)
        self.assertEqual(payload['netPayout'], 585.0)

        # Updating existing ISSUED invoice should return 200
        update_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 600,
            'partsCost': 100,
            'items': [{'description': 'Updated labor', 'cost': 600}],
            'notes': 'Updated warranty',
        }, format='json')
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()['data']['totalAmount'], 700.0)
        self.assertEqual(update_res.json()['data']['platformFee'], 70.0)
        self.assertEqual(update_res.json()['data']['netPayout'], 630.0)

        # Fetching via GET dispatch endpoint should work for customer and electrician
        self.client.force_authenticate(user=self.customer)
        get_res = self.client.get(f'/api/invoices/{self.booking.id}')
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()['data']['totalAmount'], 700.0)

    def test_issue_zero_cost_invoice_allowed_and_rejects_negative_or_non_assigned(self):
        self.client.force_authenticate(user=self.electrician_user)
        zero_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 0,
            'partsCost': 0,
            'items': [],
            'notes': 'No labor or parts charged.',
        }, format='json')
        self.assertEqual(zero_res.status_code, 201)
        self.assertEqual(zero_res.json()['data']['totalAmount'], 0.0)

        neg_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': -50,
            'partsCost': 0,
            'items': [],
        }, format='json')
        self.assertEqual(neg_res.status_code, 400)
        self.assertEqual(neg_res.json()['error']['code'], 'INVALID_AMOUNT')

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

    @override_settings(DEBUG=True)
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

    @override_settings(DEBUG=True)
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
        with override_settings(DEBUG=False, ALLOW_SANDBOX_PAYMENTS=False, SSLCOMMERZ_STORE_ID='', SSLCOMMERZ_STORE_PASS=''):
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
            self.assertEqual(len(earn['cashLedgerEntries']), 2)

            # Partial settlement of 130 allocates 120 to older job (SETTLED) + 10 to newer job (DUE with 10 remaining)
            part_res = self.client.post('/api/payments/commission-due/settle', {'amount': 130}, format='json')
            self.assertEqual(part_res.status_code, 200)
            self.assertEqual(part_res.json()['data']['remainingTotalDue'], 10.0)

            l_old = CommissionLedger.objects.get(booking=self.booking)
            l_new = CommissionLedger.objects.get(booking=booking2)
            self.assertEqual(l_old.status, CommissionStatus.SETTLED)
            self.assertEqual(l_new.status, CommissionStatus.DUE)
            self.assertEqual(l_new.settledAmount, 10.0)

            self.client.force_authenticate(user=admin_user)
            adm = self.client.get('/api/admin/commissions').json()['data']['summary']
            self.assertEqual(adm['totalCommissionEarned'], 130.0)
            self.assertEqual(adm['commissionDueCash'], 10.0)

            # Settle remaining due
            self.client.force_authenticate(user=self.electrician_user)
            full_res = self.client.post('/api/payments/commission-due/settle', {}, format='json')
            self.assertEqual(full_res.status_code, 200)
            self.assertEqual(full_res.json()['data']['remainingTotalDue'], 0.0)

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
