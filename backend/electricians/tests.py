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

    def test_public_profile_and_search_hide_sensitive_fields_and_upload_validation(self):
        from electricians.models import VerificationDocument
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.profile.addressText = 'House 10, Road 4, Banani, Dhaka'
        self.profile.rejectionReason = 'Internal compliance note'
        self.profile.save()
        VerificationDocument.objects.create(
            electricianProfile=self.profile,
            documentType='GOVERNMENT_ID',
            documentUrl='/uploads/docs/secret_nid.png',
        )

        # Public search response hides documents, rejectionReason, coordinates, email, phone, and street number
        search_res = self.client.get('/api/search/')
        self.assertEqual(search_res.status_code, 200)
        row = search_res.data['data'][0]
        for forbidden in ('documents', 'rejectionReason', 'latitude', 'longitude'):
            self.assertNotIn(forbidden, row)
        self.assertNotIn('email', row['user'])
        self.assertNotIn('phone', row['user'])
        self.assertNotIn('House 10', row.get('addressText', ''))

        # Public profile endpoint hides sensitive fields for anonymous users and other customers
        pub_res = self.client.get(f'/api/electricians/{self.profile.id}')
        self.assertEqual(pub_res.status_code, 200)
        pub_data = pub_res.data['data']
        for forbidden in ('documents', 'rejectionReason', 'latitude', 'longitude'):
            self.assertNotIn(forbidden, pub_data)
        self.assertNotIn('email', pub_data['user'])
        self.assertNotIn('phone', pub_data['user'])

        # Owner can see documents and private fields
        self.client.force_authenticate(user=self.user)
        owner_res = self.client.get(f'/api/electricians/{self.profile.id}')
        self.assertEqual(owner_res.status_code, 200)
        self.assertIn('documents', owner_res.data['data'])
        self.assertEqual(len(owner_res.data['data']['documents']), 1)

        # Admin can also see documents
        admin = User.objects.create_user(email='admin_elec@test.com', password='Password@123!', name='Admin Elec', role='ADMIN')
        self.client.force_authenticate(user=admin)
        adm_res = self.client.get(f'/api/electricians/{self.profile.id}')
        self.assertEqual(adm_res.status_code, 200)
        self.assertIn('documents', adm_res.data['data'])

        # Uploading SVG/HTML as verification document is rejected (Item 7)
        self.client.force_authenticate(user=self.user)
        svg_file = SimpleUploadedFile('evil.svg', b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', content_type='image/svg+xml')
        bad_doc = self.client.post('/api/electricians/me/documents', {'docType': 'NID', 'file': svg_file}, format='multipart')
        self.assertEqual(bad_doc.status_code, 400)
        self.assertIn(bad_doc.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))
