from django.test import TestCase
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from bookings.models import Booking, BookingStatus, BookingType, Quote, QuoteStatus
from electricians.models import ElectricianProfile, VerificationStatus

User = get_user_model()


class BookingBusinessLogicTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            email='customer_bk@test.com',
            password='Password@123',
            name='Booking Customer',
            role='CUSTOMER',
            phone='+8801711000001'
        )
        self.provider_user = User.objects.create_user(
            email='provider_bk@test.com',
            password='Password@123',
            name='Booking Provider',
            role='ELECTRICIAN',
            phone='+8801811000002'
        )
        self.provider = ElectricianProfile.objects.create(
            user=self.provider_user,
            hourlyRate=350.0,
            verificationStatus=VerificationStatus.APPROVED,
            latitude=23.8103,
            longitude=90.4125,
            city='Dhaka'
        )

    def test_direct_booking_lifecycle(self):
        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Breaker tripping in main panel',
            scheduledAt=timezone.now(),
            addressStreet='House 12, Road 5',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
        )
        self.assertEqual(booking.status, BookingStatus.PENDING)

        for next_status in [
            BookingStatus.ACCEPTED,
            BookingStatus.ON_THE_WAY,
            BookingStatus.IN_PROGRESS,
            BookingStatus.COMPLETED,
        ]:
            booking.status = next_status
            booking.save()
            booking.refresh_from_db()
            self.assertEqual(booking.status, next_status)

    def test_open_request_and_quote_submission(self):
        open_booking = Booking.objects.create(
            customer=self.customer,
            type=BookingType.OPEN_REQUEST,
            problemDescription='AC jet wash and gas refill needed',
            scheduledAt=timezone.now(),
            addressStreet='House 20, Road 8',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
        )
        self.assertIsNone(open_booking.electrician)

        quote = Quote.objects.create(
            booking=open_booking,
            electrician=self.provider,
            estimatedPrice=500.0,
            note='Can arrive within 30 mins'
        )
        self.assertEqual(quote.status, QuoteStatus.PENDING)

        quote.status = QuoteStatus.ACCEPTED
        quote.save()
        open_booking.electrician = self.provider
        open_booking.status = BookingStatus.ACCEPTED
        open_booking.save()

        open_booking.refresh_from_db()
        self.assertEqual(open_booking.electrician, self.provider)
        self.assertEqual(open_booking.status, BookingStatus.ACCEPTED)
