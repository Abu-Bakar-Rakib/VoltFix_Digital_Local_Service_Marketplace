from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from electricians.models import Category, ElectricianProfile, VerificationStatus

class ElectricianAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.category = Category.objects.create(
            name='Emergency Repairs',
            slug='emergency-repairs',
            description='Emergency services'
        )
        self.user = User.objects.create_user(
            email='electrician@test.com',
            password='Password@123',
            name='Test Electrician',
            role=User.Role.ELECTRICIAN
        )
        self.profile = ElectricianProfile.objects.create(
            user=self.user,
            hourlyRate=40.0,
            verificationStatus=VerificationStatus.APPROVED,
            latitude=23.8103,
            longitude=90.4125,
            city='Dhaka'
        )

    def test_categories_list(self):
        res = self.client.get('/api/electricians/categories')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data.get('success'))
        self.assertGreaterEqual(len(res.data.get('data', [])), 1)

    def test_search_nearby(self):
        res = self.client.get('/api/search/?lat=23.8103&lng=90.4125&radius=15')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data.get('success'))
        self.assertGreaterEqual(len(res.data.get('data', [])), 1)
        self.assertEqual(res.data['data'][0]['city'], 'Dhaka')
