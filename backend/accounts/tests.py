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
