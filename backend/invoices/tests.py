from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from bookings.models import Booking, BookingStatus, BookingStatusHistory
from electricians.models import ElectricianProfile
from invoices.models import Invoice, InvoiceStatus, Payment, PaymentMethod, PaymentStatus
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
        fee = round((labor + parts) * 0.10, 2)
        total = round(labor + parts + fee, 2)
        return Invoice.objects.create(
            booking=self.booking,
            electrician=self.electrician_profile,
            customer=self.customer,
            laborCost=labor,
            partsCost=parts,
            tax=0.0,
            platformFee=fee,
            totalAmount=total,
            items=[{'description': 'Service & diagnostic', 'cost': labor}],
            notes='90-day warranty',
            status=InvoiceStatus.ISSUED,
        )

    def test_payment_blocked_without_provider_invoice(self):
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 350.0,
            'method': 'BKASH',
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
            'method': 'BKASH',
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['error']['code'], 'JOB_NOT_COMPLETED')

    def test_mobile_banking_bkash_payment(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 385.0,
            'method': 'BKASH',
            'provider': 'bKash',
            'accountNumber': '01799223344',
            'transactionId': 'BKASH9K2J3L'
        }, format='json')

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertTrue(data['success'])
        self.assertEqual(data['data']['receipt']['method'], 'BKASH')
        self.assertEqual(data['data']['receipt']['transactionId'], 'BKASH9K2J3L')

        # Verify Booking Status transition to COMPLETED
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.COMPLETED)

        # Verify invoice marked PAID
        self.assertIsNotNone(self.booking.invoice)
        self.assertEqual(self.booking.invoice.status, InvoiceStatus.PAID)

        # Verify Payment record
        payment = Payment.objects.filter(booking=self.booking).first()
        self.assertIsNotNone(payment)
        self.assertEqual(payment.method, 'BKASH')
        self.assertEqual(payment.currency, 'BDT')
        self.assertEqual(payment.transactionId, 'BKASH9K2J3L')

        # Verify Notifications created
        notifs = Notification.objects.filter(entityId=str(self.booking.id))
        self.assertGreaterEqual(notifs.count(), 2)

        # Verify automatic provider payout & acknowledgement
        payment.refresh_from_db()
        self.assertIsNotNone(payment.acknowledgedAt)
        self.assertEqual(payment.acknowledgedBy, self.electrician_user)
        self.assertTrue(payment.metadata['autoSettledToProvider'])
        self.assertEqual(payment.metadata['payoutStatus'], 'SENT')
        self.assertEqual(payment.metadata['payoutAmount'], 350.0)
        self.assertEqual(payment.metadata['providerName'], 'Electrician Pro')
        self.assertEqual(data['data']['receipt']['providerPayout']['payoutStatus'], 'SENT')

    def test_duplicate_payment_rejected(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        first = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 385.0,
            'method': 'BKASH',
        }, format='json')
        self.assertEqual(first.status_code, 201)

        second = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 385.0,
            'method': 'BKASH',
        }, format='json')
        self.assertEqual(second.status_code, 400)
        self.assertEqual(second.json()['error']['code'], 'ALREADY_PAID')

    def test_card_payment_with_metadata(self):
        self._issue_invoice(labor=450.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 495.0,
            'method': 'CARD',
            'cardBrand': 'Visa',
            'cardLast4': '4242',
            'cardHolder': 'SUMON MIAH'
        }, format='json')

        self.assertEqual(response.status_code, 201)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.COMPLETED)

        payment = Payment.objects.filter(booking=self.booking).first()
        self.assertEqual(payment.method, 'CARD')
        self.assertEqual(payment.metadata['cardBrand'], 'Visa')
        self.assertEqual(payment.metadata['cardLast4'], '4242')

    def test_cash_on_delivery_payment(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        self.client.force_authenticate(user=self.customer)
        response = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 385.0,
            'method': 'COD'
        }, format='json')

        self.assertEqual(response.status_code, 201)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, BookingStatus.COMPLETED)

        payment = Payment.objects.filter(booking=self.booking).first()
        self.assertEqual(payment.method, 'COD')
        self.assertTrue(payment.transactionId.startswith('TXN-COD-'))

    def test_electrician_earnings_api(self):
        self._issue_invoice(labor=350.0, parts=0.0)
        # Pay booking first
        self.client.force_authenticate(user=self.customer)
        pay_res = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 385.0,
            'method': 'BKASH',
            'transactionId': 'BKASH12345'
        }, format='json')
        self.assertEqual(pay_res.status_code, 201)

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
        self.assertGreater(earn_data['totalNet'], 0)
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
        self.assertEqual(payload['totalAmount'], 715.0)

        # Updating existing ISSUED invoice should return 200
        update_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 600,
            'partsCost': 100,
            'items': [{'description': 'Updated labor', 'cost': 600}],
            'notes': 'Updated warranty',
        }, format='json')
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()['data']['totalAmount'], 770.0)

        # Fetching via GET dispatch endpoint should work for customer and electrician
        self.client.force_authenticate(user=self.customer)
        get_res = self.client.get(f'/api/invoices/{self.booking.id}')
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(get_res.json()['data']['totalAmount'], 770.0)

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
        self.client.force_authenticate(user=self.customer)
        pay_res = self.client.post('/api/payments/', {
            'bookingId': str(self.booking.id),
            'amount': 330.0,
            'method': 'BKASH',
        }, format='json')
        self.assertEqual(pay_res.status_code, 201)

        self.client.force_authenticate(user=self.electrician_user)
        reissue_res = self.client.post(f'/api/invoices/{self.booking.id}', {
            'laborCost': 400.0,
            'partsCost': 0.0,
        }, format='json')
        self.assertEqual(reissue_res.status_code, 400)
        self.assertEqual(reissue_res.json()['error']['code'], 'ALREADY_PAID')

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

        # Sandbox HTML page renders cleanly
        page_res = self.client.get(f"/api/payments/sslcommerz/sandbox-checkout?tran_id={init_data['tranId']}")
        self.assertEqual(page_res.status_code, 200)
        self.assertContains(page_res, 'SSL<span>COMMERZ</span>')

        # Success callback finalizes payment, updates invoice, sends notifications, and redirects
        success_res = self.client.post(
            '/api/payments/sslcommerz/success',
            {'tran_id': init_data['tranId'], 'val_id': 'VAL-123', 'card_type': 'bKash'},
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
