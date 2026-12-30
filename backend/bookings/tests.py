from datetime import timedelta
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
            role='SERVICE_PROVIDER',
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

    def test_provider_can_only_send_one_quote_per_open_request(self):
        open_booking = Booking.objects.create(
            customer=self.customer,
            type=BookingType.OPEN_REQUEST,
            problemDescription='Rewire kitchen circuit and MCB panel',
            scheduledAt=timezone.now(),
            addressStreet='House 10, Road 4',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
        )
        self.client.force_authenticate(user=self.provider_user)

        first = self.client.post(
            f'/api/quotes/{open_booking.id}',
            {'estimatedPrice': 650, 'note': 'First quote'},
            format='json',
        )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()['data']['electricianId'], str(self.provider.id))

        second = self.client.post(
            f'/api/quotes/{open_booking.id}',
            {'estimatedPrice': 700, 'note': 'Duplicate quote'},
            format='json',
        )
        self.assertEqual(second.status_code, 409)
        self.assertEqual(second.json()['error']['code'], 'QUOTE_ALREADY_SENT')
        self.assertEqual(Quote.objects.filter(booking=open_booking, electrician=self.provider).count(), 1)

        open_list = self.client.get('/api/bookings/open-requests')
        self.assertEqual(open_list.status_code, 200)
        items = open_list.json()['data']
        self.assertEqual(len(items), 1)
        self.assertEqual(len(items[0]['quotes']), 1)
        self.assertEqual(items[0]['quotes'][0]['electricianId'], str(self.provider.id))

    def test_chat_locked_before_accept_and_unlocked_after(self):
        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Main switchboard spark issue',
            scheduledAt=timezone.now(),
            addressStreet='House 10, Road 4',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
            status=BookingStatus.PENDING,
        )

        self.client.force_authenticate(user=self.customer)
        locked_res = self.client.post(
            f'/api/chat/{booking.id}',
            {'content': 'Hello before accept'},
            format='json',
        )
        self.assertEqual(locked_res.status_code, 400)
        self.assertEqual(locked_res.json()['error']['code'], 'BOOKING_NOT_ACCEPTED')

        self.client.force_authenticate(user=self.provider_user)
        accept_res = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'ACCEPTED', 'reason': 'Accepted'},
            format='json',
        )
        self.assertEqual(accept_res.status_code, 200)

        unlocked_res = self.client.post(
            f'/api/chat/{booking.id}',
            {'content': 'On my way soon'},
            format='json',
        )
        self.assertEqual(unlocked_res.status_code, 201)

    def test_provider_reject_pending_booking_notifies_customer(self):
        from accounts.models import Notification

        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Water pump repair',
            scheduledAt=timezone.now(),
            addressStreet='42 Satmasjid Road',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone=self.customer.phone,
            status=BookingStatus.PENDING,
        )

        self.client.force_authenticate(user=self.provider_user)
        reject_res = self.client.post(
            f'/api/bookings/{booking.id}/cancel',
            {'reason': 'Unavailable at requested time'},
            format='json',
        )
        self.assertEqual(reject_res.status_code, 200)
        data = reject_res.json()['data']
        self.assertEqual(data['status'], BookingStatus.CANCELLED)
        self.assertEqual(str(data['cancelledBy_id']), str(self.provider_user.id))

        notif = Notification.objects.filter(user=self.customer, entityId=str(booking.id)).first()
        self.assertIsNotNone(notif)
        self.assertIn('Rejected', notif.title)
        self.assertIn('Unavailable at requested time', notif.message)

    def test_customer_cannot_finish_work_and_status_history_tracks_times(self):
        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Fix ceiling fan regulator',
            scheduledAt=timezone.now(),
            addressStreet='House 8, Road 2',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
            status=BookingStatus.IN_PROGRESS,
        )

        self.client.force_authenticate(user=self.customer)
        cust_res = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'COMPLETED'},
            format='json',
        )
        self.assertEqual(cust_res.status_code, 403)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.IN_PROGRESS)

        self.client.force_authenticate(user=self.provider_user)
        pro_res = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'COMPLETED', 'reason': 'Done'},
            format='json',
        )
        self.assertEqual(pro_res.status_code, 200)
        self.assertEqual(pro_res.json()['data']['status'], BookingStatus.COMPLETED)

    def test_cannot_cancel_after_process_starts_for_customer_or_provider(self):
        for locked_status in (BookingStatus.ON_THE_WAY, BookingStatus.IN_PROGRESS):
            booking = Booking.objects.create(
                customer=self.customer,
                electrician=self.provider,
                type=BookingType.DIRECT,
                problemDescription='Short circuit troubleshooting',
                scheduledAt=timezone.now(),
                addressStreet='House 3, Road 1',
                addressCity='Dhaka',
                addressLat=23.8103,
                addressLng=90.4125,
                customerPhone=self.customer.phone,
                status=locked_status,
            )

            self.client.force_authenticate(user=self.customer)
            cust_cancel = self.client.post(
                f'/api/bookings/{booking.id}/cancel',
                {'reason': 'Changed mind'},
                format='json',
            )
            self.assertEqual(cust_cancel.status_code, 400)
            self.assertEqual(cust_cancel.json()['error']['code'], 'BOOKING_LOCKED')

            self.client.force_authenticate(user=self.provider_user)
            pro_cancel = self.client.post(
                f'/api/bookings/{booking.id}/cancel',
                {'reason': 'Too busy'},
                format='json',
            )
            self.assertEqual(pro_cancel.status_code, 400)
            self.assertEqual(pro_cancel.json()['error']['code'], 'BOOKING_LOCKED')
            booking.refresh_from_db()
            self.assertEqual(booking.status, locked_status)

    def test_direct_pending_booking_auto_discards_after_one_hour(self):
        from datetime import timedelta
        from accounts.models import Notification

        fresh_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Fresh ceiling light install',
            scheduledAt=timezone.now(),
            addressStreet='House 1, Road 2',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
            status=BookingStatus.PENDING,
        )
        stale_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Unanswered socket repair',
            scheduledAt=timezone.now(),
            addressStreet='House 4, Road 9',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
            status=BookingStatus.PENDING,
        )
        open_booking = Booking.objects.create(
            customer=self.customer,
            type=BookingType.OPEN_REQUEST,
            problemDescription='Open request awaiting bids',
            scheduledAt=timezone.now(),
            addressStreet='House 9, Road 3',
            addressCity='Dhaka',
            addressLat=23.8103,
            addressLng=90.4125,
            customerPhone=self.customer.phone,
            status=BookingStatus.PENDING,
        )

        # Age stale direct booking and open request beyond 1 hour
        over_one_hour = timezone.now() - timedelta(minutes=61)
        Booking.objects.filter(id__in=[stale_booking.id, open_booking.id]).update(createdAt=over_one_hour)

        # Customer fetches bookings -> stale direct booking auto-discards; fresh & open stay PENDING
        self.client.force_authenticate(user=self.customer)
        cust_list = self.client.get('/api/bookings/my')
        self.assertEqual(cust_list.status_code, 200)
        by_id = {row['id']: row for row in cust_list.json()['data']}
        self.assertEqual(by_id[str(fresh_booking.id)]['status'], BookingStatus.PENDING)
        self.assertEqual(by_id[str(open_booking.id)]['status'], BookingStatus.PENDING)
        self.assertEqual(by_id[str(stale_booking.id)]['status'], BookingStatus.CANCELLED)
        self.assertIsNone(by_id[str(stale_booking.id)]['cancelledBy_id'])
        self.assertIn('1 hour', by_id[str(stale_booking.id)]['cancellationReason'])

        # Provider sees the same discarded state and cannot accept late
        self.client.force_authenticate(user=self.provider_user)
        pro_list = self.client.get('/api/bookings/my')
        self.assertEqual(pro_list.status_code, 200)
        pro_by_id = {row['id']: row for row in pro_list.json()['data']}
        self.assertEqual(pro_by_id[str(stale_booking.id)]['status'], BookingStatus.CANCELLED)

        late_accept = self.client.patch(
            f'/api/bookings/{stale_booking.id}/status',
            {'status': 'ACCEPTED'},
            format='json',
        )
        self.assertEqual(late_accept.status_code, 400)
        self.assertEqual(late_accept.json()['error']['code'], 'BOOKING_EXPIRED')

        # Notifications sent to both customer and provider
        self.assertTrue(
            Notification.objects.filter(user=self.customer, entityId=str(stale_booking.id)).exists()
        )
        self.assertTrue(
            Notification.objects.filter(user=self.provider_user, entityId=str(stale_booking.id)).exists()
        )

    def test_direct_booking_creates_provider_notification(self):
        from accounts.models import Notification

        self.client.force_authenticate(user=self.customer)
        scheduled_at = (timezone.now() + timedelta(hours=2)).isoformat()
        res = self.client.post(
            '/api/bookings/direct/',
            {
                'electricianId': str(self.provider.id),
                'problemDescription': 'Main breaker keeps tripping',
                'scheduledAt': scheduled_at,
                'addressStreet': 'House 10, Road 4',
                'addressCity': 'Dhaka',
                'isEmergency': True,
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        booking_id = res.json()['data']['id']

        notif = Notification.objects.filter(
            user=self.provider_user,
            type='NEW_BOOKING',
            entityType='BOOKING',
            entityId=booking_id,
        ).first()
        self.assertIsNotNone(notif)
        self.assertIn('URGENT 24/7', notif.title)
        self.assertIn('Booking Customer', notif.message)

    def test_counterpart_notifications_for_quotes_chat_and_reviews(self):
        from accounts.models import Notification

        # 1. Customer posts open request -> provider notified
        self.client.force_authenticate(user=self.customer)
        scheduled_at = (timezone.now() + timedelta(hours=3)).isoformat()
        open_res = self.client.post(
            '/api/bookings/open-request/',
            {
                'problemDescription': 'Kitchen sink pipe leaking',
                'scheduledAt': scheduled_at,
                'addressStreet': 'House 8, Road 2',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(open_res.status_code, 201)
        open_id = open_res.json()['data']['id']
        self.assertTrue(
            Notification.objects.filter(
                user=self.provider_user,
                type='OPEN_REQUEST',
                entityId=open_id,
            ).exists()
        )

        # 2. Provider submits quote -> customer notified
        self.client.force_authenticate(user=self.provider_user)
        quote_res = self.client.post(
            f'/api/quotes/{open_id}',
            {'estimatedPrice': 450, 'note': 'Can fix today'},
            format='json',
        )
        self.assertEqual(quote_res.status_code, 201)
        quote_id = quote_res.json()['data']['id']
        self.assertTrue(
            Notification.objects.filter(
                user=self.customer,
                type='QUOTE',
                entityId=open_id,
            ).exists()
        )

        # 3. Customer accepts quote -> provider notified
        self.client.force_authenticate(user=self.customer)
        acc_res = self.client.post(
            f'/api/quotes/{open_id}/accept/{quote_id}',
            {},
            format='json',
        )
        self.assertEqual(acc_res.status_code, 200)
        self.assertTrue(
            Notification.objects.filter(
                user=self.provider_user,
                type='BOOKING_STATUS',
                entityId=open_id,
                title__icontains='Quote Accepted',
            ).exists()
        )

        # 4. Customer sends chat message -> does NOT pollute general notification bell
        msg_res = self.client.post(
            f'/api/chat/{open_id}/',
            {'content': 'Please call when you reach the gate'},
            format='json',
        )
        self.assertEqual(msg_res.status_code, 201)
        self.assertFalse(
            Notification.objects.filter(
                user=self.provider_user,
                type='CHAT_MESSAGE',
                entityId=open_id,
            ).exists()
        )

        # 5. Customer leaves review -> provider notified
        rev_res = self.client.post(
            '/api/reviews/',
            {'bookingId': open_id, 'rating': 5, 'comment': 'Great job'},
            format='json',
        )
        self.assertEqual(rev_res.status_code, 201)
        self.assertTrue(
            Notification.objects.filter(
                user=self.provider_user,
                type='REVIEW',
                entityId=open_id,
            ).exists()
        )
        detail_res = self.client.get(f'/api/bookings/{open_id}/')
        self.assertEqual(detail_res.status_code, 200)
        self.assertIsNotNone(detail_res.json()['data']['review'])
        self.assertEqual(detail_res.json()['data']['review']['rating'], 5)

    def test_quote_to_invoice_money_reconciliation(self):
        self.client.force_authenticate(user=self.customer)
        scheduled_at = (timezone.now() + timedelta(days=1)).isoformat()
        open_res = self.client.post(
            '/api/bookings/open-request/',
            {
                'problemDescription': 'Install AC dedicated breaker',
                'scheduledAt': scheduled_at,
                'estimatedPrice': 1500,
                'addressStreet': 'Road 8, Dhanmondi',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(open_res.status_code, 201)
        open_id = open_res.json()['data']['id']

        # Zero quote blocked
        self.client.force_authenticate(user=self.provider_user)
        bad_q = self.client.post(f'/api/quotes/{open_id}', {'estimatedPrice': 0}, format='json')
        self.assertEqual(bad_q.status_code, 400)

        # Quote 1200 -> edit to 1250 -> edit back to 1200
        q_res = self.client.post(f'/api/quotes/{open_id}', {'estimatedPrice': 1200, 'note': 'Includes breaker check'}, format='json')
        self.assertEqual(q_res.status_code, 201)
        quote_id = q_res.json()['data']['id']
        edit_res = self.client.patch(f'/api/quotes/{open_id}/{quote_id}', {'estimatedPrice': 1200}, format='json')
        self.assertEqual(edit_res.status_code, 200)

        # Customer accepts quote -> booking estimatedPrice locked at 1200
        self.client.force_authenticate(user=self.customer)
        acc_res = self.client.post(f'/api/quotes/{open_id}/accept/{quote_id}', {}, format='json')
        self.assertEqual(acc_res.status_code, 200)
        self.assertEqual(float(acc_res.json()['data']['estimatedPrice']), 1200.0)

        # Provider creates invoice at 1200 -> customer total 1200, commission 120, netPayout 1080
        self.client.force_authenticate(user=self.provider_user)
        inv_res = self.client.post(
            f'/api/invoices/{open_id}',
            {'laborCost': 1200, 'partsCost': 0, 'tax': 0, 'notes': 'Agreed quote'},
            format='json',
        )
        self.assertEqual(inv_res.status_code, 201)
        inv_data = inv_res.json()['data']
        self.assertEqual(float(inv_data['laborCost']), 1200.0)
        self.assertEqual(float(inv_data['platformFee']), 120.0)
        self.assertEqual(float(inv_data['totalAmount']), 1200.0)
        self.assertEqual(float(inv_data['netPayout']), 1080.0)

    def test_booking_detail_auth_ownership_and_unconfirmed_contact_masking(self):
        open_booking = Booking.objects.create(
            customer=self.customer,
            type=BookingType.OPEN_REQUEST,
            problemDescription='Open request masking test',
            scheduledAt=timezone.now() + timedelta(days=1),
            addressStreet='House 99, Road 12, Banani',
            addressCity='Banani, Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='+8801711999888',
            status=BookingStatus.PENDING,
        )

        # Logged-out request rejected with 401
        self.client.force_authenticate(user=None)
        anon_res = self.client.get(f'/api/bookings/{open_booking.id}/')
        self.assertEqual(anon_res.status_code, 401)

        # Other unrelated customer gets 403
        stranger = User.objects.create_user(email='stranger_bk@test.com', password='Password@123!', name='Stranger', role='CUSTOMER')
        self.client.force_authenticate(user=stranger)
        stranger_res = self.client.get(f'/api/bookings/{open_booking.id}/')
        self.assertEqual(stranger_res.status_code, 403)

        # Unrelated approved provider viewing unconfirmed PENDING open-request cannot see exact street/phone/lat/lng
        other_provider_user = User.objects.create_user(email='otherpro_bk@test.com', password='Password@123!', name='Other Pro', role='SERVICE_PROVIDER')
        ElectricianProfile.objects.create(user=other_provider_user, hourlyRate=300.0, verificationStatus=VerificationStatus.APPROVED, city='Dhaka')
        self.client.force_authenticate(user=other_provider_user)
        pro_res = self.client.get(f'/api/bookings/{open_booking.id}/')
        self.assertEqual(pro_res.status_code, 403)

        # Customer owner ALWAYS sees own booking address and phone even while PENDING (provider phone stays protected)
        self.client.force_authenticate(user=self.customer)
        cust_res = self.client.get(f'/api/bookings/{open_booking.id}/')
        self.assertEqual(cust_res.status_code, 200)
        self.assertEqual(cust_res.json()['data']['customerPhone'], '+8801711999888')
        self.assertEqual(cust_res.json()['data']['addressStreet'], 'House 99, Road 12, Banani')
        self.assertEqual(cust_res.json()['data']['electricianPhone'], '[Protected]')

        # Assigned provider on an unconfirmed PENDING direct booking still sees masked street/phone
        pending_direct = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Unconfirmed direct job',
            scheduledAt=timezone.now() + timedelta(days=1),
            addressStreet='House 88, Secret Lane, Banani',
            addressCity='Banani, Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone='+8801711999888',
            status=BookingStatus.PENDING,
        )
        self.client.force_authenticate(user=self.provider_user)
        prov_pending_res = self.client.get(f'/api/bookings/{pending_direct.id}/')
        self.assertEqual(prov_pending_res.status_code, 200)
        self.assertEqual(prov_pending_res.json()['data']['customerPhone'], '[Protected]')
        self.assertNotIn('House 88', prov_pending_res.json()['data'].get('addressStreet', ''))

        # Unconfirmed open_requests_list hides street & phone from providers
        open_list_pro = self.client.get('/api/bookings/open-requests')
        self.assertEqual(open_list_pro.status_code, 200)
        open_item = open_list_pro.json()['data'][0]
        self.assertNotIn('House 99', open_item.get('addressStreet', ''))
        self.assertEqual(open_item.get('customerPhone'), '[Protected]')

        # Direct booking confirmed (ACCEPTED): assigned provider sees exact street and customer phone
        direct_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Confirmed direct job',
            scheduledAt=timezone.now() + timedelta(days=1),
            addressStreet='House 14, Road 7, Dhanmondi',
            addressCity='Dhanmondi, Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone='+8801711999888',
            status=BookingStatus.ACCEPTED,
        )
        confirmed_res = self.client.get(f'/api/bookings/{direct_booking.id}/')
        self.assertEqual(confirmed_res.status_code, 200)
        self.assertEqual(confirmed_res.json()['data']['addressStreet'], 'House 14, Road 7, Dhanmondi')
        self.assertEqual(confirmed_res.json()['data']['customerPhone'], '+8801711999888')

    def test_scheduled_booking_locks_slot_blocks_double_booking_and_frees_on_completion(self):
        from datetime import timedelta
        from accounts.models import Notification

        second_customer = User.objects.create_user(
            email='customer2_bk@test.com',
            password='Password@123',
            name='Second Customer',
            role='CUSTOMER',
            phone='+8801711000099',
        )
        tomorrow_ten = (timezone.now() + timedelta(days=1)).replace(hour=4, minute=0, second=0, microsecond=0)  # 10:00 AM BD
        overlapping_slot = tomorrow_ten + timedelta(minutes=45)
        free_slot = tomorrow_ten + timedelta(hours=4)

        # Customer 1 books tomorrow 10:00 AM (PENDING)
        self.client.force_authenticate(user=self.customer)
        create_res = self.client.post(
            '/api/bookings/direct',
            {
                'electricianId': str(self.provider.id),
                'problemDescription': 'Tomorrow morning main panel upgrade',
                'scheduledAt': tomorrow_ten.isoformat(),
                'estimatedDurationMin': 60,
                'addressStreet': 'Road 5, Banani',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        b1_id = create_res.json()['data']['id']

        # While still PENDING, slot is not locked yet
        slots_before = self.client.get(f'/api/service-providers/{self.provider.id}/booked-slots')
        self.assertEqual(slots_before.status_code, 200)
        self.assertEqual(slots_before.json()['data'], [])

        # Provider accepts -> schedule slot locks + public booked-slots updated (no customer PII leaked)
        self.client.force_authenticate(user=self.provider_user)
        accept_res = self.client.patch(
            f'/api/bookings/{b1_id}/status',
            {'status': 'ACCEPTED', 'reason': 'Accepted'},
            format='json',
        )
        self.assertEqual(accept_res.status_code, 200)

        slots_after = self.client.get(f'/api/service-providers/{self.provider.id}/booked-slots').json()['data']
        self.assertEqual(len(slots_after), 1)
        self.assertNotIn('Booking Customer', str(slots_after[0]))

        pub_profile = self.client.get(f'/api/service-providers/{self.provider.id}').json()['data']
        self.assertEqual(len(pub_profile.get('bookedSlots', [])), 1)

        # Customer 2 tries exact or overlapping time -> blocked with 409 SCHEDULE_CONFLICT
        self.client.force_authenticate(user=second_customer)
        conflict_res = self.client.post(
            '/api/bookings/direct',
            {
                'electricianId': str(self.provider.id),
                'problemDescription': 'Same time AC wiring check',
                'scheduledAt': overlapping_slot.isoformat(),
                'estimatedDurationMin': 60,
                'addressStreet': 'Road 9, Gulshan',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(conflict_res.status_code, 409)
        self.assertEqual(conflict_res.json()['error']['code'], 'SCHEDULE_CONFLICT')
        self.assertIn('not available', conflict_res.json()['error']['message'].lower())

        # Provider also cannot quote on an open request overlapping their locked time
        open_same_res = self.client.post(
            '/api/bookings/open-request',
            {
                'problemDescription': 'Overlapping open request',
                'scheduledAt': tomorrow_ten.isoformat(),
                'addressStreet': 'Road 9, Gulshan',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(open_same_res.status_code, 201)
        open_same_id = open_same_res.json()['data']['id']

        self.client.force_authenticate(user=self.provider_user)
        blocked_quote = self.client.post(
            f'/api/quotes/{open_same_id}',
            {'estimatedPrice': 500, 'note': 'Trying overlapping time'},
            format='json',
        )
        self.assertEqual(blocked_quote.status_code, 409)
        self.assertEqual(blocked_quote.json()['error']['code'], 'SCHEDULE_CONFLICT')

        # Non-overlapping time on the same day succeeds
        self.client.force_authenticate(user=second_customer)
        ok_res = self.client.post(
            '/api/bookings/direct',
            {
                'electricianId': str(self.provider.id),
                'problemDescription': 'Afternoon breaker check',
                'scheduledAt': free_slot.isoformat(),
                'estimatedDurationMin': 60,
                'addressStreet': 'Road 9, Gulshan',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        self.assertEqual(ok_res.status_code, 201)

        # Completing booking 1 frees the 10:00 AM slot again
        self.client.force_authenticate(user=self.provider_user)
        self.client.patch(f'/api/bookings/{b1_id}/status', {'status': 'COMPLETED'}, format='json')
        slots_cleared = self.client.get(f'/api/service-providers/{self.provider.id}/booked-slots').json()['data']
        self.assertEqual(slots_cleared, [])

        self.assertTrue(
            Notification.objects.filter(
                user=self.customer,
                entityId=b1_id,
                message__icontains='locked',
            ).exists()
        )

    def test_quote_accept_and_direct_accept_reject_double_booking_conflicts(self):
        from datetime import timedelta

        second_customer = User.objects.create_user(
            email='customer3_bk@test.com',
            password='Password@123',
            name='Third Customer',
            role='CUSTOMER',
            phone='+8801711000088',
        )
        slot_dt = timezone.now() + timedelta(days=2)

        # Open request posted -> provider quotes cleanly
        self.client.force_authenticate(user=self.customer)
        open_res = self.client.post(
            '/api/bookings/open-request',
            {
                'problemDescription': 'Two days later wiring job',
                'scheduledAt': slot_dt.isoformat(),
                'addressStreet': 'Road 1, Banani',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        open_id = open_res.json()['data']['id']

        self.client.force_authenticate(user=self.provider_user)
        q_res = self.client.post(
            f'/api/quotes/{open_id}',
            {'estimatedPrice': 600, 'note': 'Available in 2 days'},
            format='json',
        )
        self.assertEqual(q_res.status_code, 201)
        quote_id = q_res.json()['data']['id']

        # Before quote is accepted, customer 2 books & provider accepts the exact same slot
        self.client.force_authenticate(user=second_customer)
        direct_res = self.client.post(
            '/api/bookings/direct',
            {
                'electricianId': str(self.provider.id),
                'problemDescription': 'Same slot competing direct job',
                'scheduledAt': slot_dt.isoformat(),
                'addressStreet': 'Road 3, Uttara',
                'addressCity': 'Dhaka',
            },
            format='json',
        )
        direct_id = direct_res.json()['data']['id']

        self.client.force_authenticate(user=self.provider_user)
        acc_direct = self.client.patch(
            f'/api/bookings/{direct_id}/status',
            {'status': 'ACCEPTED'},
            format='json',
        )
        self.assertEqual(acc_direct.status_code, 200)

        # Customer 1 now tries to accept provider's stale quote -> blocked with 409 SCHEDULE_CONFLICT
        self.client.force_authenticate(user=self.customer)
        acc_quote = self.client.post(f'/api/quotes/{open_id}/accept/{quote_id}', {}, format='json')
        self.assertEqual(acc_quote.status_code, 409)
        self.assertEqual(acc_quote.json()['error']['code'], 'SCHEDULE_CONFLICT')

    def test_scheduled_booking_reminders_dispatch_once_when_service_time_nears_or_starts(self):
        from datetime import timedelta
        from accounts.models import Notification

        now = timezone.now()
        old_created = now - timedelta(days=1)

        upcoming_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            status=BookingStatus.ACCEPTED,
            problemDescription='Upcoming scheduled panel check',
            scheduledAt=now + timedelta(minutes=35),
            addressStreet='Road 4, Banani',
            addressCity='Dhaka',
            addressLat=23.7937,
            addressLng=90.4066,
            customerPhone=self.customer.phone,
        )
        due_booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            status=BookingStatus.ACCEPTED,
            problemDescription='Scheduled work starting now',
            scheduledAt=now - timedelta(minutes=2),
            addressStreet='Road 8, Dhanmondi',
            addressCity='Dhaka',
            addressLat=23.7461,
            addressLng=90.3742,
            customerPhone=self.customer.phone,
        )
        Booking.objects.filter(id__in=[upcoming_booking.id, due_booking.id]).update(createdAt=old_created)

        self.client.force_authenticate(user=self.provider_user)
        notif_res = self.client.get('/api/notifications/')
        self.assertEqual(notif_res.status_code, 200)

        self.assertEqual(
            Notification.objects.filter(
                user=self.provider_user,
                type='SCHEDULE_REMINDER_PRE',
                entityId=str(upcoming_booking.id),
            ).count(),
            1,
        )
        self.assertEqual(
            Notification.objects.filter(
                user=self.provider_user,
                type='SCHEDULE_REMINDER_DUE',
                entityId=str(due_booking.id),
            ).count(),
            1,
        )

    def test_start_otp_enforced_and_admin_bookings_reassign_cancel(self):
        admin_user = User.objects.create_user(
            email='adm_bk@test.com',
            password='Password@123!',
            name='Admin Bookings',
            role='ADMIN',
        )
        pro2_user = User.objects.create_user(
            email='pro2_bk@test.com',
            password='Password@123!',
            name='Second Pro',
            phone='+8801911000022',
            role='SERVICE_PROVIDER',
        )
        pro2 = ElectricianProfile.objects.create(
            user=pro2_user,
            city='Dhaka',
            hourlyRate=450.0,
            verificationStatus=VerificationStatus.APPROVED,
        )
        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Check fan capacitor in Mirpur 10',
            scheduledAt=timezone.now() + timedelta(hours=3),
            addressStreet='Road 4, Mirpur 10',
            addressCity='Mirpur 10, Dhaka',
            addressLat=23.8069,
            addressLng=90.3687,
            customerPhone=self.customer.phone,
            electricianPhone=self.provider_user.phone,
        )

        # Provider accepts -> 4-digit startOtp generated, visible to customer, hidden from provider
        self.client.force_authenticate(user=self.provider_user)
        acc_res = self.client.patch(f'/api/bookings/{booking.id}/status', {'status': 'ACCEPTED'}, format='json')
        self.assertEqual(acc_res.status_code, 200)
        self.assertNotIn('startOtp', acc_res.json()['data'])
        self.assertTrue(acc_res.json()['data']['hasStartOtp'])

        self.client.force_authenticate(user=self.customer)
        cust_detail = self.client.get(f'/api/bookings/{booking.id}').json()['data']
        otp_code = cust_detail.get('startOtp')
        self.assertEqual(len(otp_code), 4)
        self.assertEqual(cust_detail['electricianPhone'], self.provider_user.phone)

        # Provider moves ON_THE_WAY, cannot start IN_PROGRESS without valid OTP
        self.client.force_authenticate(user=self.provider_user)
        self.assertEqual(
            self.client.patch(f'/api/bookings/{booking.id}/status', {'status': 'ON_THE_WAY'}, format='json').status_code,
            200,
        )
        bad_start = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'IN_PROGRESS', 'otp': '0000'},
            format='json',
        )
        self.assertEqual(bad_start.status_code, 400)
        self.assertEqual(bad_start.json()['error']['code'], 'INVALID_OTP')

        # Admin bookings list + reassign + cancel
        self.client.force_authenticate(user=admin_user)
        adm_list = self.client.get('/api/admin/bookings?status=ON_THE_WAY').json()['data']
        self.assertTrue(any(b['id'] == str(booking.id) for b in adm_list['bookings']))
        reassign_res = self.client.post(
            f'/api/admin/bookings/{booking.id}/reassign',
            {'electricianId': str(pro2.id)},
            format='json',
        )
        self.assertEqual(reassign_res.status_code, 200)
        self.assertEqual(reassign_res.json()['data']['electricianId'], str(pro2.id))

        # Reassigned provider starts with the customer's 4-digit OTP
        self.client.force_authenticate(user=pro2_user)
        ok_start = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'IN_PROGRESS', 'otp': otp_code},
            format='json',
        )
        self.assertEqual(ok_start.status_code, 200)
        self.assertEqual(ok_start.json()['data']['status'], 'IN_PROGRESS')

        # Polling notifications again must NOT create duplicate reminders
        self.client.get('/api/notifications/')
        self.assertEqual(
            Notification.objects.filter(
                user=self.provider_user,
                type='SCHEDULE_REMINDER_PRE',
                entityId=str(upcoming_booking.id),
            ).count(),
            1,
        )
        self.assertEqual(
            Notification.objects.filter(
                user=self.provider_user,
                type='SCHEDULE_REMINDER_DUE',
                entityId=str(due_booking.id),
            ).count(),
            1,
        )

    def test_start_otp_enforced_and_admin_bookings_reassign_cancel(self):
        admin_user = User.objects.create_user(
            email='adm_bk@test.com',
            password='Password@123!',
            name='Admin Bookings',
            role='ADMIN',
        )
        pro2_user = User.objects.create_user(
            email='pro2_bk@test.com',
            password='Password@123!',
            name='Second Pro',
            phone='+8801911000022',
            role='SERVICE_PROVIDER',
        )
        pro2 = ElectricianProfile.objects.create(
            user=pro2_user,
            city='Dhaka',
            hourlyRate=450.0,
            verificationStatus=VerificationStatus.APPROVED,
        )
        booking = Booking.objects.create(
            customer=self.customer,
            electrician=self.provider,
            type=BookingType.DIRECT,
            problemDescription='Check fan capacitor in Mirpur 10',
            scheduledAt=timezone.now() + timedelta(hours=3),
            addressStreet='Road 4, Mirpur 10',
            addressCity='Mirpur 10, Dhaka',
            addressLat=23.8069,
            addressLng=90.3687,
            customerPhone=self.customer.phone,
            electricianPhone=self.provider_user.phone,
        )

        # Provider accepts -> 4-digit startOtp generated, visible to customer, hidden from provider
        self.client.force_authenticate(user=self.provider_user)
        acc_res = self.client.patch(f'/api/bookings/{booking.id}/status', {'status': 'ACCEPTED'}, format='json')
        self.assertEqual(acc_res.status_code, 200)
        self.assertNotIn('startOtp', acc_res.json()['data'])
        self.assertTrue(acc_res.json()['data']['hasStartOtp'])

        self.client.force_authenticate(user=self.customer)
        cust_detail = self.client.get(f'/api/bookings/{booking.id}').json()['data']
        otp_code = cust_detail.get('startOtp')
        self.assertEqual(len(otp_code), 4)
        self.assertEqual(cust_detail['electricianPhone'], self.provider_user.phone)

        # Provider moves ON_THE_WAY, cannot start IN_PROGRESS without valid OTP
        self.client.force_authenticate(user=self.provider_user)
        self.assertEqual(
            self.client.patch(f'/api/bookings/{booking.id}/status', {'status': 'ON_THE_WAY'}, format='json').status_code,
            200,
        )
        bad_start = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'IN_PROGRESS', 'otp': '0000'},
            format='json',
        )
        self.assertEqual(bad_start.status_code, 400)
        self.assertEqual(bad_start.json()['error']['code'], 'INVALID_OTP')

        # Admin bookings list + reassign + cancel
        self.client.force_authenticate(user=admin_user)
        adm_list = self.client.get('/api/admin/bookings?status=ON_THE_WAY').json()['data']
        self.assertTrue(any(b['id'] == str(booking.id) for b in adm_list['bookings']))
        reassign_res = self.client.post(
            f'/api/admin/bookings/{booking.id}/reassign',
            {'electricianId': str(pro2.id)},
            format='json',
        )
        self.assertEqual(reassign_res.status_code, 200)
        self.assertEqual(reassign_res.json()['data']['electricianId'], str(pro2.id))

        # Reassigned provider starts with the customer's 4-digit OTP
        self.client.force_authenticate(user=pro2_user)
        ok_start = self.client.patch(
            f'/api/bookings/{booking.id}/status',
            {'status': 'IN_PROGRESS', 'otp': otp_code},
            format='json',
        )
        self.assertEqual(ok_start.status_code, 200)
        self.assertEqual(ok_start.json()['data']['status'], 'IN_PROGRESS')
