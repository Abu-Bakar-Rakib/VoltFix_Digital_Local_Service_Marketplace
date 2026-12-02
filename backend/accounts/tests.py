from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User

class AuthAPITests(TestCase):
    def setUp(self):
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

        avatar = SimpleUploadedFile('avatar.png', b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR', content_type='image/png')
        res = self.client.post('/api/auth/register', {
            'name': 'New Pro',
            'email': 'newpro@example.com',
            'password': 'Password@123',
            'phone': '+8801700112233',
            'role': 'ELECTRICIAN',
            'nidNumber': '1999123456789',
            'tradeLicenseNumber': 'LIC-TEST-01',
            'avatar': avatar,
        }, format='multipart')
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(res.data['data']['accessToken'])

        pro_user = User.objects.get(email='newpro@example.com')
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
        with self.settings(DEBUG=True):
            forgot_res = self.client.post('/api/auth/forgot-password', {'email': 'resetme@example.com'}, format='json')
            self.assertEqual(forgot_res.status_code, 200)
            token = forgot_res.data['data']['resetToken']
            reset_res = self.client.post('/api/auth/reset-password', {'token': token, 'newPassword': 'NewPassword@123'}, format='json')
            self.assertEqual(reset_res.status_code, 200)

        login_res = self.client.post('/api/auth/login', {'email': 'resetme@example.com', 'password': 'NewPassword@123'}, format='json')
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
