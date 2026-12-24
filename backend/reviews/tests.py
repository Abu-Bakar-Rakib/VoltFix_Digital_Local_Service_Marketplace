from django.test import TestCase
from django.utils import timezone
from django.contrib.auth import get_user_model
from bookings.models import Booking, BookingStatus, BookingType
from electricians.models import ElectricianProfile, VerificationStatus
from reviews.models import Review, Dispute, DisputeStatus

User = get_user_model()


class ReviewAndDisputeTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            email='customer_rev@test.com',
            password='Password@123',
            name='Review Customer',
            role='CUSTOMER',
            phone='+8801711000011'
        )
        self.provider_user = User.objects.create_user(
            email='provider_rev@test.com',
            password='Password@123',
            name='Review Provider',
            role='SERVICE_PROVIDER',
            phone='+8801811000012'
        )
        self.admin = User.objects.create_user(
            email='admin_rev@test.com',
            password='Password@123',
            name='Admin User',
            role='ADMIN',
            is_staff=True
        )
        self.provider = ElectricianProfile.objects.create(
            user=self.provider_user,
            hourlyRate=400.0,
            verificationStatus=VerificationStatus.APPROVED,
            latitude=23.8103,
            longitude=90.4125,
            city='Dhaka'
        )
        self.booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            status=BookingStatus.COMPLETED,
            problemDescription='Ceiling fan installation',
            scheduledAt=timezone.now(),
            addressStreet='House 5, Road 2',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
        )

    def test_review_updates_provider_rating(self):
        Review.objects.create(
            booking=self.booking,
            customer=self.customer,
            electrician=self.provider,
            rating=5,
            comment='Clean and fast installation.'
        )
        self.provider.refresh_from_db()
        self.assertEqual(self.provider.ratingAverage, 5.0)
        self.assertEqual(self.provider.reviewCount, 1)

    def test_dispute_creation_and_admin_resolution(self):
        dispute = Dispute.objects.create(
            booking=self.booking,
            raisedBy=self.customer,
            reason='Overcharged for wiring parts'
        )
        self.assertEqual(dispute.status, DisputeStatus.OPEN)

        dispute.status = DisputeStatus.RESOLVED
        dispute.resolution = 'Partial refund issued to customer.'
        dispute.resolvedBy = self.admin
        dispute.resolvedAt = timezone.now()
        dispute.save()

        dispute.refresh_from_db()
        self.assertEqual(dispute.status, DisputeStatus.RESOLVED)
        self.assertEqual(dispute.resolvedBy, self.admin)

    def test_create_review_requires_explicit_star_rating(self):
        from rest_framework.test import APIClient

        client = APIClient()
        client.force_authenticate(user=self.customer)

        missing_rating = client.post('/api/reviews/', {
            'bookingId': str(self.booking.id),
            'comment': 'Great job!',
        }, format='json')
        self.assertEqual(missing_rating.status_code, 400)
        self.assertEqual(missing_rating.json()['error']['code'], 'INVALID_RATING')

        zero_rating = client.post('/api/reviews/', {
            'bookingId': str(self.booking.id),
            'rating': 0,
            'comment': '',
        }, format='json')
        self.assertEqual(zero_rating.status_code, 400)
        self.assertEqual(zero_rating.json()['error']['code'], 'INVALID_RATING')

        valid_review = client.post('/api/reviews/', {
            'bookingId': str(self.booking.id),
            'rating': 4,
            'comment': '',
        }, format='json')
        self.assertEqual(valid_review.status_code, 201)
        self.assertEqual(valid_review.json()['data']['rating'], 4)

    def test_dispute_upload_rejects_svg_and_spoofed_executables(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from rest_framework.test import APIClient

        client = APIClient()
        client.force_authenticate(user=self.customer)
        spoofed_png = SimpleUploadedFile('exploit.png', b'<svg onload=alert(1)>', content_type='image/png')
        bad_res = client.post(
            '/api/reviews/disputes',
            {'bookingId': str(self.booking.id), 'reason': 'Spoofed upload', 'description': 'Attempted spoofed SVG', 'evidence': spoofed_png},
            format='multipart',
        )
        self.assertEqual(bad_res.status_code, 400)
        self.assertIn(bad_res.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))

        html_file = SimpleUploadedFile('page.html', b'<html><script>alert(1)</script></html>', content_type='text/html')
        bad_html = client.post(
            '/api/reviews/disputes',
            {'bookingId': str(self.booking.id), 'reason': 'HTML upload', 'description': 'Attempted HTML upload', 'evidence': html_file},
            format='multipart',
        )
        self.assertEqual(bad_html.status_code, 400)
        self.assertIn(bad_html.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))

        exe_file = SimpleUploadedFile('payload.exe', b'MZ\x90\x00\x03\x00\x00\x00', content_type='application/octet-stream')
        bad_exe = client.post(
            '/api/reviews/disputes',
            {'bookingId': str(self.booking.id), 'reason': 'EXE upload', 'description': 'Attempted PE executable', 'evidence': exe_file},
            format='multipart',
        )
        self.assertEqual(bad_exe.status_code, 400)
        self.assertIn(bad_exe.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))

        oversize_png = SimpleUploadedFile('huge.jpg', b'\xff\xd8\xff' + b'0' * (5 * 1024 * 1024 + 100), content_type='image/jpeg')
        bad_big = client.post(
            '/api/reviews/disputes',
            {'bookingId': str(self.booking.id), 'reason': 'Big upload', 'description': 'Attempted >5MB file', 'evidence': oversize_png},
            format='multipart',
        )
        self.assertEqual(bad_big.status_code, 400)
        self.assertEqual(bad_big.json()['error']['code'], 'FILE_TOO_LARGE')

        pdf_file = SimpleUploadedFile('receipt.pdf', b'%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF', content_type='application/pdf')
        ok_res = client.post(
            '/api/reviews/disputes',
            {'bookingId': str(self.booking.id), 'reason': 'Valid evidence', 'description': 'PDF receipt proof', 'evidence': pdf_file},
            format='multipart',
        )
        self.assertEqual(ok_res.status_code, 201)
        evidence_url = ok_res.json()['data']['evidencePhotos'][0]
        self.assertTrue(evidence_url.startswith('/uploads/disputes/'))
        serve_res = None
        try:
            serve_res = client.get(evidence_url)
            self.assertEqual(serve_res.status_code, 200)
            self.assertEqual(serve_res['X-Content-Type-Options'], 'nosniff')
            self.assertIn('Content-Disposition', serve_res)
        finally:
            if serve_res is not None and hasattr(serve_res, 'close'):
                serve_res.close()
            from django.core.files.storage import default_storage
            rel = evidence_url[len('/uploads/'):]
            if default_storage.exists(rel):
                default_storage.delete(rel)
