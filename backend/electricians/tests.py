from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User
from electricians.models import Category, ElectricianProfile, Service, VerificationStatus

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
            role=User.Role.SERVICE_PROVIDER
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
        res = self.client.get('/api/service-providers/categories')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data.get('success'))
        self.assertGreaterEqual(len(res.data.get('data', [])), 1)
        legacy_res = self.client.get('/api/electricians/categories')
        self.assertEqual(legacy_res.status_code, 200)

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
        pub_res = self.client.get(f'/api/service-providers/{self.profile.id}')
        self.assertEqual(pub_res.status_code, 200)
        pub_data = pub_res.data['data']
        for forbidden in ('documents', 'rejectionReason', 'latitude', 'longitude'):
            self.assertNotIn(forbidden, pub_data)
        self.assertNotIn('email', pub_data['user'])
        self.assertNotIn('phone', pub_data['user'])

        # Owner can see documents and private fields
        self.client.force_authenticate(user=self.user)
        owner_res = self.client.get(f'/api/service-providers/{self.profile.id}')
        self.assertEqual(owner_res.status_code, 200)
        self.assertIn('documents', owner_res.data['data'])
        self.assertEqual(len(owner_res.data['data']['documents']), 1)

        # Admin can also see documents
        admin = User.objects.create_user(email='admin_elec@test.com', password='Password@123!', name='Admin Elec', role='ADMIN')
        self.client.force_authenticate(user=admin)
        adm_res = self.client.get(f'/api/service-providers/{self.profile.id}')
        self.assertEqual(adm_res.status_code, 200)
        self.assertIn('documents', adm_res.data['data'])

        # Uploading SVG/HTML as verification document is rejected (Item 7)
        self.client.force_authenticate(user=self.user)
        svg_file = SimpleUploadedFile('evil.svg', b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', content_type='image/svg+xml')
        bad_doc = self.client.post('/api/service-providers/me/documents', {'docType': 'NID', 'file': svg_file}, format='multipart')
        self.assertEqual(bad_doc.status_code, 400)
        self.assertIn(bad_doc.json()['error']['code'], ('UNSAFE_FILE_TYPE', 'INVALID_FILE_TYPE'))

    def _create_provider(
        self,
        email,
        name,
        *,
        hourly_rate=350.0,
        rating=0.0,
        review_count=0,
        experience=5,
        lat=23.8103,
        lng=90.4125,
        city='Dhaka',
        bio='',
        skills=None,
        emergency=True,
        online=True,
        status=VerificationStatus.APPROVED,
        suspended=False,
        category=None,
        service_title=None,
    ):
        user = User.objects.create_user(
            email=email,
            password='Password@123',
            name=name,
            role=User.Role.SERVICE_PROVIDER,
        )
        profile = ElectricianProfile.objects.create(
            user=user,
            hourlyRate=hourly_rate,
            ratingAverage=rating,
            reviewCount=review_count,
            experienceYears=experience,
            latitude=lat,
            longitude=lng,
            city=city,
            bio=bio,
            skills=skills or [],
            emergencyAvailable=emergency,
            isOnline=online,
            verificationStatus=status,
            isSuspended=suspended,
        )
        if category:
            Service.objects.create(
                electricianProfile=profile,
                category=category,
                title=service_title or f'{category.name} Service',
                basePrice=hourly_rate,
            )
        return profile

    def test_search_word_boundary_and_substring_matching(self):
        cat_ac = Category.objects.create(name='AC & Refrigeration (HVAC)', slug='ac-refrigeration')
        cat_carp = Category.objects.create(name='Carpentry & Woodwork', slug='carpentry-woodwork')
        cat_plumb = Category.objects.create(name='Plumbing & Sanitary', slug='plumbing-sanitary')
        cat_app = Category.objects.create(name='Home Appliance Repair', slug='appliance-repair')

        self._create_provider(
            'ac@test.com',
            'Tanvir AC Pro',
            bio='Certified HVAC technician',
            skills=['Split AC Jet Wash'],
            category=cat_ac,
        )
        # Bio/skills contain "space" & "surface" (substring "ac"), must NOT match query="AC"
        self._create_provider(
            'carp@test.com',
            'Master Carpenter',
            bio='Surface finishing and space saving cabinets',
            skills=['Facade Woodwork', 'Cabinet Fitting'],
            category=cat_carp,
        )
        self._create_provider(
            'plumb@test.com',
            'Rafiq Plumber',
            bio='Expert plumbing and sanitary fittings',
            skills=['Pipe Leak Repair'],
            category=cat_plumb,
        )
        self._create_provider(
            'tv@test.com',
            'Delwar Appliance',
            bio='Smart TV wall mounting pro',
            skills=['TV Wall Mounting'],
            category=cat_app,
        )
        self._create_provider(
            'tvs@test.com',
            'Zahidul Appliance',
            bio='Repairs washing machines and smart TVs',
            skills=['Washing Machine Repair'],
            category=cat_app,
        )

        ac_res = self.client.get('/api/search/?query=AC')
        self.assertEqual(ac_res.status_code, 200)
        ac_names = [row['user']['name'] for row in ac_res.data['data']]
        self.assertEqual(ac_names, ['Tanvir AC Pro'])

        tv_res = self.client.get('/api/search/?query=TV')
        self.assertEqual(tv_res.status_code, 200)
        tv_names = {row['user']['name'] for row in tv_res.data['data']}
        self.assertEqual(tv_names, {'Delwar Appliance', 'Zahidul Appliance'})

        plumb_res = self.client.get('/api/search/?query=plumbing')
        self.assertEqual(plumb_res.status_code, 200)
        plumb_names = [row['user']['name'] for row in plumb_res.data['data']]
        self.assertEqual(plumb_names, ['Rafiq Plumber'])

    def test_search_category_by_slug_and_uuid(self):
        cat_plumb = Category.objects.create(name='Plumbing & Sanitary', slug='plumbing-sanitary')
        self._create_provider('plumber1@test.com', 'Plumber One', category=cat_plumb)

        by_slug = self.client.get('/api/search/?categoryId=plumbing-sanitary')
        self.assertEqual(by_slug.status_code, 200)
        self.assertEqual(by_slug.data['meta']['total'], 1)
        self.assertEqual(by_slug.data['data'][0]['user']['name'], 'Plumber One')

        by_uuid = self.client.get(f'/api/search/?categoryId={cat_plumb.id}')
        self.assertEqual(by_uuid.status_code, 200)
        self.assertEqual(by_uuid.data['meta']['total'], 1)
        self.assertEqual(by_uuid.data['data'][0]['user']['name'], 'Plumber One')

        missing_slug = self.client.get('/api/search/?categoryId=no-such-category')
        self.assertEqual(missing_slug.status_code, 200)
        self.assertEqual(missing_slug.data['meta']['total'], 0)
        self.assertEqual(missing_slug.data['data'], [])

    def test_search_filters_radius_and_visibility(self):
        # Approved close emergency/online match
        self._create_provider(
            'close@test.com',
            'Close Verified Pro',
            hourly_rate=300.0,
            rating=4.8,
            review_count=4,
            lat=23.8120,
            lng=90.4130,
            emergency=True,
            online=True,
        )
        # ~3.7km away from default search center
        self._create_provider(
            'mid@test.com',
            'Mid Distance Pro',
            hourly_rate=500.0,
            rating=3.5,
            review_count=2,
            lat=23.7800,
            lng=90.4000,
            emergency=False,
            online=False,
        )
        # Far outside 25km radius (Chittagong)
        self._create_provider(
            'far@test.com',
            'Chittagong Pro',
            lat=22.3569,
            lng=91.7832,
            city='Chittagong',
        )
        # Non-approved or suspended accounts must NEVER appear in search
        self._create_provider('pending@test.com', 'Pending Pro', status=VerificationStatus.PENDING)
        self._create_provider('rejected@test.com', 'Rejected Pro', status=VerificationStatus.REJECTED)
        self._create_provider('suspended@test.com', 'Suspended Pro', suspended=True)

        default_res = self.client.get('/api/search/?radius=25')
        names_25 = {r['user']['name'] for r in default_res.data['data']}
        self.assertIn('Close Verified Pro', names_25)
        self.assertIn('Mid Distance Pro', names_25)
        self.assertNotIn('Chittagong Pro', names_25)
        self.assertNotIn('Pending Pro', names_25)
        self.assertNotIn('Rejected Pro', names_25)
        self.assertNotIn('Suspended Pro', names_25)

        r2 = self.client.get('/api/search/?radius=2')
        names_2 = {r['user']['name'] for r in r2.data['data']}
        self.assertIn('Close Verified Pro', names_2)
        self.assertNotIn('Mid Distance Pro', names_2)

        em_res = self.client.get('/api/search/?emergencyOnly=true')
        em_names = {r['user']['name'] for r in em_res.data['data']}
        self.assertIn('Close Verified Pro', em_names)
        self.assertNotIn('Mid Distance Pro', em_names)

        on_res = self.client.get('/api/search/?availableNow=true')
        on_names = {r['user']['name'] for r in on_res.data['data']}
        self.assertIn('Close Verified Pro', on_names)
        self.assertNotIn('Mid Distance Pro', on_names)

        rate_res = self.client.get('/api/search/?minRating=4.5')
        rate_names = [r['user']['name'] for r in rate_res.data['data']]
        self.assertEqual(rate_names, ['Close Verified Pro'])

        price_res = self.client.get('/api/search/?minPrice=250&maxPrice=350')
        price_names = {r['user']['name'] for r in price_res.data['data']}
        self.assertIn('Close Verified Pro', price_names)
        self.assertNotIn('Mid Distance Pro', price_names)

    def test_search_sorting_pagination_and_geo_fallback(self):
        self._create_provider('p1@test.com', 'Budget Pro', hourly_rate=200.0, rating=4.2, experience=2)
        self._create_provider('p2@test.com', 'Veteran Pro', hourly_rate=550.0, rating=4.9, experience=15)
        self._create_provider('p3@test.com', 'Mid Pro', hourly_rate=350.0, rating=4.5, experience=7)

        asc = self.client.get('/api/search/?sort=price_asc&limit=20')
        asc_rates = [r['hourlyRate'] for r in asc.data['data']]
        self.assertEqual(asc_rates, sorted(asc_rates))

        desc = self.client.get('/api/search/?sort=price_desc&limit=20')
        desc_rates = [r['hourlyRate'] for r in desc.data['data']]
        self.assertEqual(desc_rates, sorted(desc_rates, reverse=True))

        top = self.client.get('/api/search/?sort=rating_desc&limit=20')
        self.assertEqual(top.data['data'][0]['user']['name'], 'Veteran Pro')

        exp = self.client.get('/api/search/?sort=experience_desc&limit=20')
        self.assertEqual(exp.data['data'][0]['user']['name'], 'Veteran Pro')

        p1 = self.client.get('/api/search/?page=1&limit=2')
        p2 = self.client.get('/api/search/?page=2&limit=2')
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(p2.status_code, 200)
        self.assertEqual(len(p1.data['data']), 2)
        self.assertEqual(p1.data['meta']['total'], 4)  # 3 created + 1 from setUp
        self.assertEqual(p1.data['meta']['totalPages'], 2)
        ids_p1 = {r['id'] for r in p1.data['data']}
        ids_p2 = {r['id'] for r in p2.data['data']}
        self.assertEqual(len(ids_p1 & ids_p2), 0)

        fallback = self.client.get('/api/search/?lat=invalid&lng=invalid&radius=bad&page=abc&limit=xyz&minRating=nan&minPrice=bad&maxPrice=inf')
        self.assertEqual(fallback.status_code, 200)
        self.assertEqual(fallback.data['meta']['total'], 4)
        self.assertEqual(fallback.data['meta']['page'], 1)
        self.assertEqual(fallback.data['meta']['limit'], 12)

    def test_favorites_list_toggle_and_remove_works_without_500(self):
        pro = self._create_provider('favpro@test.com', 'Fav Specialist')
        customer = User.objects.create_user(
            email='favcust@test.com',
            password='Password@123!',
            name='Fav Customer',
            role='CUSTOMER',
        )
        self.client.force_authenticate(user=customer)
        add_res = self.client.post(f'/api/service-providers/{pro.id}/favorite')
        self.assertEqual(add_res.status_code, 201)

        list_res = self.client.get('/api/service-providers/favorites')
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.data['data']), 1)
        self.assertEqual(list_res.data['data'][0]['id'], str(pro.id))

        del_res = self.client.delete(f'/api/service-providers/{pro.id}/favorite')
        self.assertEqual(del_res.status_code, 200)
        list_after = self.client.get('/api/service-providers/favorites')
        self.assertEqual(list_after.status_code, 200)
        self.assertEqual(list_after.data['data'], [])
