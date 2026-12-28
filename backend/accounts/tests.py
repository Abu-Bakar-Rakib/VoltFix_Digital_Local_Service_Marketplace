import io
import os
import re
import subprocess
import sys
from PIL import Image
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from accounts.models import User, RevokedToken


def _make_png_bytes():
    buf = io.BytesIO()
    Image.new('RGB', (4, 4), color=(245, 158, 11)).save(buf, format='PNG')
    return buf.getvalue()


class AuthAPITests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_user_registration(self):
        payload = {
            'name': 'Test User',
            'email': 'testuser@example.com',
            'password': 'Password@123',
            'role': 'CUSTOMER',
            'phone': '+8801700000099'
        }
        res = self.client.post('/api/auth/register', payload, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data.get('success'))
        self.assertIn('accessToken', res.data['data'])
        self.assertEqual(res.data['data']['user']['email'], 'testuser@example.com')

    def test_user_login(self):
        user = User.objects.create_user(
            email='loginuser@example.com',
            password='Password@123',
            name='Login User',
            role=User.Role.CUSTOMER
        )
        payload = {
            'email': 'loginuser@example.com',
            'password': 'Password@123'
        }
        res = self.client.post('/api/auth/login', payload, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data.get('success'))
        self.assertIn('accessToken', res.data['data'])

    def test_health_check(self):
        res = self.client.get('/api/health')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get('status'), 'healthy')

    def test_provider_verification_nid_login_and_admin_directory_flow(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from electricians.models import ElectricianProfile, VerificationDocument

        avatar = SimpleUploadedFile('avatar.png', _make_png_bytes(), content_type='image/png')
        res = self.client.post('/api/auth/register', {
            'name': 'New Pro',
            'email': 'newpro@example.com',
            'password': 'Password@123',
            'phone': '+8801700112233',
            'role': 'SERVICE_PROVIDER',
            'nidNumber': '1999123456789',
            'tradeLicenseNumber': 'LIC-TEST-01',
            'avatar': avatar,
        }, format='multipart')
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(res.data['data']['accessToken'])

        pro_user = User.objects.get(email='newpro@example.com')
        self.assertEqual(pro_user.role, User.Role.SERVICE_PROVIDER)
        self.assertFalse(pro_user.isVerified)
        profile = ElectricianProfile.objects.get(user=pro_user)
        self.assertEqual(profile.verificationStatus, 'PENDING')
        self.assertTrue(VerificationDocument.objects.filter(electricianProfile=profile, documentType='GOVERNMENT_ID', documentNumber='1999123456789').exists())
        self.assertTrue(VerificationDocument.objects.filter(electricianProfile=profile, documentType='TRADE_LICENSE', documentNumber='LIC-TEST-01').exists())

        # Blocked before admin approval
        login_res = self.client.post('/api/auth/login', {
            'email': 'newpro@example.com',
            'password': 'Password@123',
        }, format='json')
        self.assertEqual(login_res.status_code, 403)

        # Admin checks directory (pending pro must NOT appear yet) & approves
        admin = User.objects.create_user(email='admin_test@example.com', password='Password@123', name='Admin', role=User.Role.ADMIN)
        self.client.force_authenticate(user=admin)
        dir_before = self.client.get('/api/admin/users')
        self.assertFalse(any(u['email'] == 'newpro@example.com' for u in dir_before.data['data']))

        approve_res = self.client.post(f'/api/admin/verifications/{profile.id}', {'status': 'APPROVED'}, format='json')
        self.assertEqual(approve_res.status_code, 200)
        pro_user.refresh_from_db()
        self.assertTrue(pro_user.isVerified)

        dir_after = self.client.get('/api/admin/users')
        self.assertTrue(any(u['email'] == 'newpro@example.com' for u in dir_after.data['data']))

        # Now login succeeds with email and password only (no NID required on sign in)
        self.client.force_authenticate(user=None)
        ok_login = self.client.post('/api/auth/login', {
            'email': 'newpro@example.com',
            'password': 'Password@123',
        }, format='json')
        self.assertEqual(ok_login.status_code, 200)
        self.assertIn('accessToken', ok_login.data['data'])

    def test_profile_update_and_password_reset(self):
        user = User.objects.create_user(email='resetme@example.com', password='OldPassword@123', name='Old Name', role=User.Role.CUSTOMER)
        self.client.force_authenticate(user=user)
        patch_res = self.client.patch('/api/auth/me', {'name': 'Updated Name', 'phone': '+8801812345678'}, format='json')
        self.assertEqual(patch_res.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.name, 'Updated Name')

        self.client.force_authenticate(user=None)
        mail.outbox.clear()
        with self.settings(DEBUG=True, EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
            forgot_res = self.client.post('/api/auth/forgot-password', {'email': 'resetme@example.com'}, format='json')
            self.assertEqual(forgot_res.status_code, 200)
            self.assertIsNone(forgot_res.data.get('data'))
            self.assertNotIn('resetToken', str(forgot_res.content))
            self.assertEqual(len(mail.outbox), 1)
            match = re.search(r'token=([^\s]+)', mail.outbox[0].body)
            self.assertIsNotNone(match)
            token = match.group(1)
            reset_res = self.client.post('/api/auth/reset-password', {'token': token, 'newPassword': 'NewPassword@123!'}, format='json')
            self.assertEqual(reset_res.status_code, 200)

        login_res = self.client.post('/api/auth/login', {'email': 'resetme@example.com', 'password': 'NewPassword@123!'}, format='json')
        self.assertEqual(login_res.status_code, 200)

    def test_admin_analytics_returns_business_series_and_breakdowns(self):
        admin = User.objects.create_user(
            email='admin_analytics@example.com',
            password='Password@123',
            name='Analytics Admin',
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(user=admin)
        res = self.client.get('/api/admin/analytics')
        self.assertEqual(res.status_code, 200)
        data = res.data['data']
        self.assertIn('completionRate', data)
        self.assertIn('averageOrderValue', data)
        self.assertIn('statusBreakdown', data)
        self.assertIn('paymentMethods', data)
        self.assertIn('topCategories', data)
        self.assertEqual(len(data['dailySeries']), 30)
        self.assertEqual(len(data['monthlySeries']), 12)
        self.assertGreaterEqual(len(data['yearlySeries']), 3)
        self.assertGreaterEqual(len(data['availableYears']), 3)

        # Filtered month/year query should return matching activeFilter metadata
        filtered_res = self.client.get('/api/admin/analytics?view=month&year=2026&month=12')
        self.assertEqual(filtered_res.status_code, 200)
        self.assertEqual(filtered_res.data['data']['activeFilter']['view'], 'month')
        self.assertEqual(filtered_res.data['data']['activeFilter']['year'], 2026)
        self.assertEqual(filtered_res.data['data']['activeFilter']['month'], 12)

    def test_admin_analytics_math_parity(self):
        from bookings.models import Booking, BookingStatus
        from electricians.models import ElectricianProfile
        from invoices.models import Invoice, InvoiceStatus, Payment, PaymentStatus, CommissionLedger, CommissionStatus

        admin = User.objects.create_user(
            email='admin_math@example.com',
            password='Password@123!',
            name='Math Admin',
            role=User.Role.ADMIN,
        )
        cust = User.objects.create_user(
            email='cust_math@example.com',
            password='Password@123!',
            name='Math Customer',
            role=User.Role.CUSTOMER,
        )
        prov_u = User.objects.create_user(
            email='prov_math@example.com',
            password='Password@123!',
            name='Math Provider',
            role=User.Role.SERVICE_PROVIDER,
        )
        prov = ElectricianProfile.objects.create(user=prov_u, hourlyRate=500.0, city='Dhaka', verificationStatus='APPROVED')

        b1 = Booking.objects.create(
            customer=cust, electrician=prov, problemDescription='Job 1', scheduledAt=timezone.now(),
            addressStreet='S1', addressCity='Dhaka', addressLat=23.8, addressLng=90.4, status=BookingStatus.COMPLETED,
        )
        inv1 = Invoice.objects.create(
            booking=b1, electrician=prov, customer=cust, laborCost=1000.0, partsCost=0.0,
            tax=0.0, platformFee=100.0, totalAmount=1000.0, status=InvoiceStatus.PAID,
        )
        pay1 = Payment.objects.create(
            booking=b1, invoice=inv1, customer=cust, amount=1000.0, method='ONLINE_SANDBOX', status=PaymentStatus.COMPLETED,
        )
        CommissionLedger.objects.create(
            booking=b1, invoice=inv1, payment=pay1, electrician=prov, customer=cust,
            grossAmount=1000.0, commissionRate=0.10, commissionAmount=100.0, netPayout=900.0,
            paymentMethod='ONLINE_SANDBOX', status=CommissionStatus.DEDUCTED,
        )

        # Broken completed booking with NO invoice/ledger should not desync completedBookings from ledger count
        Booking.objects.create(
            customer=cust, electrician=prov, problemDescription='Orphan completed', scheduledAt=timezone.now(),
            addressStreet='S2', addressCity='Dhaka', addressLat=23.8, addressLng=90.4, status=BookingStatus.COMPLETED,
        )

        self.client.force_authenticate(user=admin)
        data = self.client.get('/api/admin/analytics').json()['data']
        self.assertEqual(data['totalRevenue'], 1000.0)
        self.assertEqual(data['platformEarnings'], 100.0)
        self.assertEqual(sum(m['amount'] for m in data['paymentMethods']), data['totalRevenue'])
        self.assertEqual(data['completedBookings'], 1)


class SecurityHardeningTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_role_admin_registration_blocked_and_no_privileged_flags(self):
        res = self.client.post('/api/auth/register', {
            'name': 'Evil Attacker',
            'email': 'eviladmin@example.com',
            'password': 'StrongPass@2026!',
            'role': 'ADMIN',
        }, format='json')
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()['error']['code'], 'FORBIDDEN_ROLE')
        self.assertFalse(User.objects.filter(email='eviladmin@example.com').exists())

        ok_res = self.client.post('/api/auth/register', {
            'name': 'Normal User',
            'email': 'normaluser@example.com',
            'password': 'StrongPass@2026!',
            'role': 'CUSTOMER',
        }, format='json')
        self.assertEqual(ok_res.status_code, 201)
        u = User.objects.get(email='normaluser@example.com')
        self.assertEqual(u.role, User.Role.CUSTOMER)
        self.assertFalse(u.is_staff)
        self.assertFalse(u.is_superuser)
        self.assertNotIn('verificationToken', ok_res.json().get('data', {}))

    def test_seed_voltfix_skips_admin_without_env_and_never_resets_existing_admin(self):
        prev_pass = os.environ.pop('SEED_ADMIN_PASSWORD', None)
        try:
            call_command('seed_voltfix')
            self.assertFalse(User.objects.filter(role=User.Role.ADMIN).exists())

            existing = User.objects.create_user(
                email='admin@voltfix.com',
                password='OriginalAdminPassword#99',
                name='Existing Admin',
                role=User.Role.ADMIN,
                is_staff=True,
                is_superuser=True,
            )
            os.environ['SEED_ADMIN_PASSWORD'] = 'NewAttemptedSeedPass#88'
            call_command('seed_voltfix')
            existing.refresh_from_db()
            self.assertTrue(existing.check_password('OriginalAdminPassword#99'))
            self.assertFalse(existing.check_password('NewAttemptedSeedPass#88'))
        finally:
            if prev_pass is not None:
                os.environ['SEED_ADMIN_PASSWORD'] = prev_pass
            else:
                os.environ.pop('SEED_ADMIN_PASSWORD', None)

    def test_secret_key_required_when_missing_from_env(self):
        env = dict(os.environ)
        env['DJANGO_SKIP_DOTENV'] = '1'
        env['DJANGO_SETTINGS_MODULE'] = 'voltfix.settings'
        env.pop('DJANGO_SECRET_KEY', None)
        env.pop('SECRET_KEY', None)
        proc = subprocess.run(
            [sys.executable, '-c', 'import django; django.setup()'],
            cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn('DJANGO_SECRET_KEY', proc.stderr + proc.stdout)

    def test_token_type_claim_refresh_rotation_and_logout_blacklist(self):
        User.objects.create_user(
            email='tokenuser@example.com',
            password='StrongPass@2026!',
            name='Token User',
            role=User.Role.CUSTOMER,
        )
        login_res = self.client.post('/api/auth/login', {
            'email': 'tokenuser@example.com',
            'password': 'StrongPass@2026!',
        }, format='json')
        self.assertEqual(login_res.status_code, 200)
        access_token = login_res.json()['data']['accessToken']
        self.assertNotIn('refreshToken', login_res.json()['data'])

        # Refresh cookie attributes set securely in HttpOnly cookie only
        cookie = login_res.cookies.get('refreshToken')
        self.assertIsNotNone(cookie)
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], 'Lax')
        refresh_token = cookie.value

        # Refresh token MUST be rejected when presented as Bearer access token (Item 8)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh_token}')
        bad_me = self.client.get('/api/auth/me')
        self.assertEqual(bad_me.status_code, 401)

        # Access token works on /api/auth/me
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')
        good_me = self.client.get('/api/auth/me')
        self.assertEqual(good_me.status_code, 200)

        # Refresh rotates token and blacklists old refresh token
        self.client.credentials()
        ref_res = self.client.post('/api/auth/refresh', {'refreshToken': refresh_token}, format='json')
        self.assertEqual(ref_res.status_code, 200)
        new_cookie = ref_res.cookies.get('refreshToken')
        self.assertIsNotNone(new_cookie)
        new_refresh = new_cookie.value
        self.assertNotEqual(new_refresh, refresh_token)
        self.assertTrue(RevokedToken.objects.exists())

        # Replaying rotated old refresh token fails with 401
        self.client.cookies.clear()
        replay_res = self.client.post('/api/auth/refresh', {'refreshToken': refresh_token}, format='json')
        self.assertEqual(replay_res.status_code, 401)

        # Logout revokes current refresh token so it can no longer refresh
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ref_res.json()['data']['accessToken']}")
        out_res = self.client.post('/api/auth/logout', {'refreshToken': new_refresh}, format='json')
        self.assertEqual(out_res.status_code, 200)
        self.client.credentials()
        self.client.cookies.clear()
        post_logout_ref = self.client.post('/api/auth/refresh', {'refreshToken': new_refresh}, format='json')
        self.assertEqual(post_logout_ref.status_code, 401)

    def test_password_complexity_generic_login_error_and_throttle(self):
        # Too short & common passwords rejected
        for weak in ('123456', 'password', '12345678'):
            res = self.client.post('/api/auth/register', {
                'name': 'Weak User',
                'email': f'weak_{weak}@example.com',
                'password': weak,
                'role': 'CUSTOMER',
            }, format='json')
            self.assertEqual(res.status_code, 400)
            self.assertEqual(res.json()['error']['code'], 'WEAK_PASSWORD')

        User.objects.create_user(
            email='throttle@example.com',
            password='StrongPass@2026!',
            name='Throttle User',
            role=User.Role.CUSTOMER,
        )
        # Unknown email and wrong password return identical generic message
        r_unknown = self.client.post('/api/auth/login', {'email': 'nobody@example.com', 'password': 'x'}, format='json')
        r_wrong = self.client.post('/api/auth/login', {'email': 'throttle@example.com', 'password': 'wrong'}, format='json')
        self.assertEqual(r_unknown.status_code, 401)
        self.assertEqual(r_wrong.status_code, 401)
        self.assertEqual(r_unknown.json()['error']['message'], r_wrong.json()['error']['message'])

        # Exceeding 5 login attempts per minute triggers 429
        for _ in range(4):
            self.client.post('/api/auth/login', {'email': 'throttle@example.com', 'password': 'wrong'}, format='json')
        r_blocked = self.client.post('/api/auth/login', {'email': 'throttle@example.com', 'password': 'wrong'}, format='json')
        self.assertEqual(r_blocked.status_code, 429)

    def test_avatar_rejects_external_url_svg_and_serves_safe_headers(self):
        user = User.objects.create_user(
            email='avatarsec@example.com',
            password='StrongPass@2026!',
            name='Avatar User',
            role=User.Role.CUSTOMER,
        )
        self.client.force_authenticate(user=user)

        ext_res = self.client.post('/api/auth/me/avatar', {'avatarUrl': 'https://evil.example.com/steal.png'}, format='json')
        self.assertEqual(ext_res.status_code, 400)
        self.assertEqual(ext_res.json()['error']['code'], 'INVALID_AVATAR_URL')

        svg_file = SimpleUploadedFile('evil.svg', b'<svg><script>alert(1)</script></svg>', content_type='image/svg+xml')
        bad_res = self.client.post('/api/auth/me/avatar', {'avatar': svg_file}, format='multipart')
        self.assertEqual(bad_res.status_code, 400)
        self.assertIn(bad_res.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))

        png_file = SimpleUploadedFile('photo.png', _make_png_bytes(), content_type='image/png')
        ok_res = self.client.post('/api/auth/me/avatar', {'avatar': png_file}, format='multipart')
        self.assertEqual(ok_res.status_code, 200)
        avatar_url = ok_res.json()['data']['avatarUrl']
        self.assertTrue(avatar_url.startswith('/uploads/avatars/'))
        serve_res = None
        try:
            serve_res = self.client.get(avatar_url)
            self.assertEqual(serve_res.status_code, 200)
            self.assertEqual(serve_res['X-Content-Type-Options'], 'nosniff')
            self.assertIn('Content-Disposition', serve_res)
        finally:
            if serve_res is not None and hasattr(serve_res, 'close'):
                serve_res.close()
            from django.core.files.storage import default_storage
            rel = avatar_url[len('/uploads/'):]
            if default_storage.exists(rel):
                default_storage.delete(rel)

    def test_default_is_authenticated_protects_private_endpoints(self):
        for url in ('/api/auth/me', '/api/bookings/my', '/api/payments/earnings', '/api/admin/commissions', '/api/chat/unread'):
            res = self.client.get(url)
            self.assertEqual(res.status_code, 401, f'Expected 401 on {url}, got {res.status_code}')

    def test_multi_role_concurrent_tabs_refresh_and_logout_isolated(self):
        from electricians.models import ElectricianProfile, VerificationStatus

        cust = User.objects.create_user(email='multicust@example.com', password='StrongPass@2026!', name='Cust', role=User.Role.CUSTOMER)
        pro = User.objects.create_user(email='multipro@example.com', password='StrongPass@2026!', name='Pro', role=User.Role.SERVICE_PROVIDER, isVerified=True)
        ElectricianProfile.objects.create(user=pro, verificationStatus=VerificationStatus.APPROVED, hourlyRate=200)
        admin = User.objects.create_superuser(email='multiadmin@example.com', password='StrongPass@2026!', name='Admin')

        # Log into Customer, then Provider, then Admin in the same browser cookie jar
        r_c = self.client.post('/api/auth/login', {'email': cust.email, 'password': 'StrongPass@2026!'}, format='json')
        self.assertEqual(r_c.status_code, 200)
        r_p = self.client.post('/api/auth/login', {'email': pro.email, 'password': 'StrongPass@2026!'}, format='json')
        self.assertEqual(r_p.status_code, 200)
        r_a = self.client.post('/api/auth/login', {'email': admin.email, 'password': 'StrongPass@2026!'}, format='json')
        self.assertEqual(r_a.status_code, 200)

        # Customer tab refreshes using role=CUSTOMER even after Admin logged in last
        ref_c = self.client.post('/api/auth/refresh', {'role': 'CUSTOMER'}, format='json')
        self.assertEqual(ref_c.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ref_c.json()['data']['accessToken']}")
        me_c = self.client.get('/api/auth/me')
        self.assertEqual(me_c.status_code, 200)
        self.assertEqual(me_c.json()['data']['role'], 'CUSTOMER')
        self.client.credentials()

        # Customer logout only clears CUSTOMER refresh session, keeping ADMIN and SERVICE_PROVIDER active
        out_c = self.client.post('/api/auth/logout', {'role': 'CUSTOMER'}, format='json')
        self.assertEqual(out_c.status_code, 200)

        ref_a = self.client.post('/api/auth/refresh', {'role': 'ADMIN'}, format='json')
        self.assertEqual(ref_a.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ref_a.json()['data']['accessToken']}")
        me_a = self.client.get('/api/auth/me')
        self.assertEqual(me_a.json()['data']['role'], 'ADMIN')
        self.client.credentials()

        ref_p = self.client.post('/api/auth/refresh', {'role': 'SERVICE_PROVIDER'}, format='json')
        self.assertEqual(ref_p.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ref_p.json()['data']['accessToken']}")
        me_p = self.client.get('/api/auth/me')
        self.assertEqual(me_p.status_code, 200)
        self.assertEqual(me_p.json()['data']['role'], 'SERVICE_PROVIDER')

    def test_admin_user_directory_reflects_provider_offline_as_inactive(self):
        from electricians.models import ElectricianProfile, VerificationStatus

        admin = User.objects.create_superuser(email='diradmin@example.com', password='StrongPass@2026!', name='Dir Admin')
        pro = User.objects.create_user(email='dirpro@example.com', password='StrongPass@2026!', name='Dir Pro', role=User.Role.SERVICE_PROVIDER, isVerified=True)
        ElectricianProfile.objects.create(user=pro, verificationStatus=VerificationStatus.APPROVED, isOnline=True, hourlyRate=200)
        cust = User.objects.create_user(email='dircust@example.com', password='StrongPass@2026!', name='Dir Cust', role=User.Role.CUSTOMER)

        # Initially online
        self.client.force_authenticate(user=admin)
        users_res = self.client.get('/api/admin/users').json()['data']
        pro_row = next(u for u in users_res if u['email'] == pro.email)
        cust_row = next(u for u in users_res if u['email'] == cust.email)
        self.assertTrue(pro_row['isActive'])
        self.assertIs(pro_row['isOnline'], True)
        self.assertIsNone(cust_row['isOnline'])

        # Provider goes offline -> Admin directory sees isOnline=False while isActive stays True
        self.client.force_authenticate(user=pro)
        tog_off = self.client.post('/api/service-providers/me/toggle-online', {}, format='json')
        self.assertEqual(tog_off.status_code, 200)
        self.assertIs(tog_off.json()['data']['isOnline'], False)

        self.client.force_authenticate(user=admin)
        users_after = self.client.get('/api/admin/users').json()['data']
        pro_after = next(u for u in users_after if u['email'] == pro.email)
        self.assertTrue(pro_after['isActive'])
        self.assertIs(pro_after['isOnline'], False)
