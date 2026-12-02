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
            role='ELECTRICIAN',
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
