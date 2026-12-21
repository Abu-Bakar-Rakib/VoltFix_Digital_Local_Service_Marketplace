import os
from django.core.management.base import BaseCommand
from datetime import datetime, timedelta
from django.utils import timezone
from accounts.models import User, Address
from electricians.models import Category, ElectricianProfile, Service, AvailabilitySlot, VerificationDocument, VerificationStatus, PricingType, DocumentType
from bookings.models import Booking, BookingPhoto, BookingStatusHistory, Quote, BookingStatus, BookingType, QuoteStatus
from invoices.models import Invoice, Payment, InvoiceStatus, PaymentMethod, PaymentStatus
from reviews.models import Review

class Command(BaseCommand):
    help = 'Seeds VoltFix database with complete initial data (Admin, Categories, Electricians, Customers, Bookings, Reviews)'

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE('🌱 Starting VoltFix Database Seeding in Django...'))

        # 1. Create Admin only if missing and SEED_ADMIN_PASSWORD is supplied; never overwrite existing admin password
        seed_admin_email = os.environ.get('SEED_ADMIN_EMAIL', 'admin@voltfix.com').strip().lower() or 'admin@voltfix.com'
        seed_admin_password = os.environ.get('SEED_ADMIN_PASSWORD', '').strip()
        existing_admin = User.objects.filter(email=seed_admin_email).first()
        if existing_admin:
            self.stdout.write(
                self.style.WARNING(
                    f'ℹ️ Admin already exists ({seed_admin_email}); skipping creation and keeping existing password.'
                )
            )
        elif not seed_admin_password:
            self.stdout.write(
                self.style.WARNING(
                    '⚠️ SEED_ADMIN_PASSWORD is not set; skipping admin user creation. Set SEED_ADMIN_PASSWORD or use managesuperuser/createsuperuser.'
                )
            )
        else:
            User.objects.create_superuser(
                email=seed_admin_email,
                password=seed_admin_password,
                name='System Administrator',
                phone='+8801700000001',
                avatarUrl='',
            )
            self.stdout.write(self.style.SUCCESS(f'✅ Admin created: {seed_admin_email}'))

        # 2. Create Categories
        category_data = [
            {'name': 'Electrical Services & Wiring', 'slug': 'electrical-services', 'description': 'Full house wiring, switchboard installation, lighting fixtures, circuit breaker replacement, and electrical fault diagnostics.', 'iconUrl': 'Zap'},
            {'name': 'Plumbing & Sanitary', 'slug': 'plumbing-sanitary', 'description': 'Pipe leak detection and repair, bathroom fittings, faucet/shower replacements, water pump & tank installation, and drain unblocking.', 'iconUrl': 'Droplets'},
            {'name': 'AC & Refrigeration (HVAC)', 'slug': 'ac-refrigeration', 'description': 'Air conditioner deep master servicing, jet wash, refrigerant gas refill, compressor replacement, and refrigerator repairs.', 'iconUrl': 'Wind'},
            {'name': 'Home Appliance Repair', 'slug': 'appliance-repair', 'description': 'Washing machine repair, microwave ovens, water geyser element replacements, induction cooktops, and TV wall mounting.', 'iconUrl': 'Tv'},
            {'name': 'Carpentry & Woodwork', 'slug': 'carpentry-woodwork', 'description': 'Door lock and handle replacement, furniture assembly and restoration, kitchen cabinet hinges, and custom wooden shelving.', 'iconUrl': 'Hammer'},
            {'name': 'Painting & Wall Care', 'slug': 'painting-wall-care', 'description': 'Interior and exterior home wall painting, damp proofing, waterproofing treatments, wall putty, and decorative textured finishes.', 'iconUrl': 'Paintbrush'},
            {'name': 'House Deep Cleaning', 'slug': 'house-cleaning', 'description': 'Full apartment deep cleaning, kitchen degreasing, bathroom descaling, sofa & carpet shampooing, and water tank sanitization.', 'iconUrl': 'Sparkles'},
            {'name': 'Pest Control Services', 'slug': 'pest-control', 'description': 'Eco-safe extermination treatments for termites, cockroaches, bedbugs, mosquitoes, and rodents.', 'iconUrl': 'ShieldAlert'},
            {'name': 'Handyman & General Fixes', 'slug': 'handyman-repairs', 'description': 'Precision wall drilling, picture and mirror hanging, curtain rods, door closer adjustments, and minor tile and masonry repairs.', 'iconUrl': 'Tool'},
            {'name': '24/7 Emergency Repairs', 'slug': 'emergency-repairs', 'description': 'Immediate 30-min rapid emergency dispatch for severe water leaks, bursting pipes, sparking breaker boxes, or total power outage.', 'iconUrl': 'AlertTriangle'},
        ]

        categories = []
        cat_map = {}
        for cat in category_data:
            c, _ = Category.objects.update_or_create(slug=cat['slug'], defaults=cat)
            categories.append(c)
            cat_map[cat['slug']] = c
        self.stdout.write(self.style.SUCCESS(f'✅ {len(categories)} Household Categories seeded.'))

        # 3. Create Diverse Household Specialists & Electricians
        electrician_seeds = [
            # 1. Master Electrician
            {
                'name': 'Tariqul Islam',
                'email': 'tariqul.electric@gmail.com',
                'phone': '+8801811223344',
                'avatarUrl': '',
                'bio': 'Licensed Master Electrician with 12+ years experience in smart panels, commercial wiring, lighting installations, and 24/7 electrical emergency diagnostics.',
                'experienceYears': 12,
                'skills': ['Emergency Electrical', 'House Wiring', 'Smart Panels', 'Circuit Breakers', 'Short Circuit Fix'],
                'serviceRadiusKm': 25.0,
                'latitude': 23.7925,
                'longitude': 90.4078,
                'addressText': 'Road 11, Block D, Gulshan 1',
                'city': 'Dhaka',
                'hourlyRate': 45.0,
                'emergencyAvailable': True,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'electrical-services',
                'services': [
                    {'title': 'Complete Room Wiring & Switchboard Setup', 'price': 80.0, 'cat': 'electrical-services', 'type': PricingType.FIXED, 'dur': 180},
                    {'title': 'Circuit Breaker & Short Circuit Isolation', 'price': 40.0, 'cat': 'electrical-services', 'type': PricingType.INSPECTION, 'dur': 60},
                    {'title': 'Urgent 24/7 Power Outage & Spark Repair', 'price': 50.0, 'cat': 'emergency-repairs', 'type': PricingType.FIXED, 'dur': 60},
                ]
            },
            # 2. Master Plumber
            {
                'name': 'Rafiqul Hassan',
                'email': 'rafiqul.plumbing@gmail.com',
                'phone': '+8801822334455',
                'avatarUrl': '',
                'bio': 'Master Plumber specializing in concealed pipe leak detection, bathroom sanitary fittings, pressure pump installation, and drain unblocking.',
                'experienceYears': 10,
                'skills': ['Pipe Leak Repair', 'Sanitary Fittings', 'Water Pump Installation', 'Drain Unblocking', 'Water Heater Setup'],
                'serviceRadiusKm': 20.0,
                'latitude': 23.7465,
                'longitude': 90.3742,
                'addressText': 'Road 7A, Dhanmondi',
                'city': 'Dhaka',
                'hourlyRate': 35.0,
                'emergencyAvailable': True,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'plumbing-sanitary',
                'services': [
                    {'title': 'Concealed Pipe Leak Detection & Repair', 'price': 35.0, 'cat': 'plumbing-sanitary', 'type': PricingType.FIXED, 'dur': 120},
                    {'title': 'Bathroom Faucet, Shower & Commode Fitting', 'price': 25.0, 'cat': 'plumbing-sanitary', 'type': PricingType.FIXED, 'dur': 90},
                    {'title': 'Water Pump & Roof Tank Installation', 'price': 60.0, 'cat': 'plumbing-sanitary', 'type': PricingType.FIXED, 'dur': 180},
                    {'title': 'Emergency Burst Pipe & Severe Leak Dispatch', 'price': 45.0, 'cat': 'emergency-repairs', 'type': PricingType.FIXED, 'dur': 60},
                ]
            },
            # 3. AC & Refrigeration Specialist
            {
                'name': 'Tanvir Ahmed',
                'email': 'tanvir.hvac@gmail.com',
                'phone': '+8801933445566',
                'avatarUrl': '',
                'bio': 'Certified HVAC & refrigeration technician. Expert in high-pressure jet wash servicing, R32/R410A gas top-up, compressor repairs, and refrigerator maintenance.',
                'experienceYears': 8,
                'skills': ['Split AC Jet Wash', 'Gas Refill (R32/R410A)', 'Compressor Troubleshooting', 'Fridge Cooling Repair', 'Inverter PCB Fix'],
                'serviceRadiusKm': 22.0,
                'latitude': 23.8699,
                'longitude': 90.3995,
                'addressText': 'Sector 3, Uttara Model Town',
                'city': 'Dhaka',
                'hourlyRate': 40.0,
                'emergencyAvailable': True,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'ac-refrigeration',
                'services': [
                    {'title': 'Split AC Master Servicing & High-Pressure Jet Wash', 'price': 25.0, 'cat': 'ac-refrigeration', 'type': PricingType.FIXED, 'dur': 60},
                    {'title': 'AC Refrigerant Gas Leak Detection & Top-up', 'price': 45.0, 'cat': 'ac-refrigeration', 'type': PricingType.FIXED, 'dur': 90},
                    {'title': 'Refrigerator Cooling Failure & Thermostat Fix', 'price': 30.0, 'cat': 'ac-refrigeration', 'type': PricingType.INSPECTION, 'dur': 60},
                ]
            },
            # 4. Home Appliance Expert
            {
                'name': 'Zahidul Karim',
                'email': 'zahidul.appliances@gmail.com',
                'phone': '+8801644556677',
                'avatarUrl': '',
                'bio': 'Household appliance repair pro for automatic washing machines, microwave ovens, electric water geysers, induction hobs, and smart TVs.',
                'experienceYears': 9,
                'skills': ['Washing Machine Motor Repair', 'Microwave Magnetron Fix', 'Water Geyser Coil Replacement', 'Induction Cooktop Fix', 'TV Wall Mounting'],
                'serviceRadiusKm': 18.0,
                'latitude': 23.7937,
                'longitude': 90.4066,
                'addressText': 'Block C, Banani',
                'city': 'Dhaka',
                'hourlyRate': 35.0,
                'emergencyAvailable': False,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'appliance-repair',
                'services': [
                    {'title': 'Washing Machine Drum & Motor Diagnostic', 'price': 35.0, 'cat': 'appliance-repair', 'type': PricingType.INSPECTION, 'dur': 75},
                    {'title': 'Microwave Oven Heating & Fuse Repair', 'price': 25.0, 'cat': 'appliance-repair', 'type': PricingType.FIXED, 'dur': 60},
                    {'title': 'Electric Water Geyser Element & Thermostat Fix', 'price': 30.0, 'cat': 'appliance-repair', 'type': PricingType.FIXED, 'dur': 60},
                ]
            },
            # 5. Master Carpenter
            {
                'name': 'Abdur Rahim',
                'email': 'abdur.carpenter@gmail.com',
                'phone': '+8801755667788',
                'avatarUrl': '',
                'bio': 'Experienced master carpenter for custom wooden cabinetry, furniture assembly, smart door lock installations, hinge repairs, and wooden polish.',
                'experienceYears': 14,
                'skills': ['Door Locks & Handles', 'Furniture Assembly', 'Kitchen Cabinets', 'Hinges & Sliders', 'Wood Polishing'],
                'serviceRadiusKm': 20.0,
                'latitude': 23.8041,
                'longitude': 90.3687,
                'addressText': 'Section 10, Mirpur',
                'city': 'Dhaka',
                'hourlyRate': 30.0,
                'emergencyAvailable': True,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'carpentry-woodwork',
                'services': [
                    {'title': 'Door Lock, Mortise Lock & Handle Installation', 'price': 18.0, 'cat': 'carpentry-woodwork', 'type': PricingType.FIXED, 'dur': 60},
                    {'title': 'Flat-Pack Bed, Wardrobe & Table Assembly', 'price': 35.0, 'cat': 'carpentry-woodwork', 'type': PricingType.FIXED, 'dur': 150},
                    {'title': 'Kitchen Cabinet Hinge Adjustment & Repair', 'price': 20.0, 'cat': 'carpentry-woodwork', 'type': PricingType.FIXED, 'dur': 75},
                ]
            },
            # 6. Professional Painter & Waterproofing
            {
                'name': 'Shamim Reza',
                'email': 'shamim.painter@gmail.com',
                'phone': '+8801866778899',
                'avatarUrl': '',
                'bio': 'Interior & exterior painting expert with proven expertise in damp wall waterproofing, texture finishes, wall putty smoothing, and weather-proof coatings.',
                'experienceYears': 11,
                'skills': ['Interior Wall Painting', 'Exterior Painting', 'Damp Proofing', 'Putty & Sanding', 'Waterproof Membrane'],
                'serviceRadiusKm': 25.0,
                'latitude': 23.7534,
                'longitude': 90.3621,
                'addressText': 'Lalmatia Block B',
                'city': 'Dhaka',
                'hourlyRate': 30.0,
                'emergencyAvailable': False,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'painting-wall-care',
                'services': [
                    {'title': 'Single Room Full Wall Painting & Primer', 'price': 70.0, 'cat': 'painting-wall-care', 'type': PricingType.FIXED, 'dur': 360},
                    {'title': 'Damp Wall Waterproofing & Anti-Fungal Treatment', 'price': 50.0, 'cat': 'painting-wall-care', 'type': PricingType.FIXED, 'dur': 180},
                ]
            },
            # 7. House Deep Cleaning & Sanitization Pro
            {
                'name': 'Aklima Begum',
                'email': 'aklima.cleanpro@gmail.com',
                'phone': '+8801777889900',
                'avatarUrl': '',
                'bio': 'Professional housekeeping and deep cleaning lead. Specialized in complete flat deep scrub, kitchen degreasing, bathroom descaling, and water tank cleaning.',
                'experienceYears': 7,
                'skills': ['Full Apartment Deep Clean', 'Kitchen Degreasing', 'Bathroom Descaling', 'Sofa Shampooing', 'Water Tank Cleaning'],
                'serviceRadiusKm': 15.0,
                'latitude': 23.8223,
                'longitude': 90.4274,
                'addressText': 'Block F, Bashundhara R/A',
                'city': 'Dhaka',
                'hourlyRate': 25.0,
                'emergencyAvailable': False,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'house-cleaning',
                'services': [
                    {'title': 'Bathroom & Kitchen Deep Sanitization Scrub', 'price': 35.0, 'cat': 'house-cleaning', 'type': PricingType.FIXED, 'dur': 120},
                    {'title': 'Full 3-Bedroom Apartment Deep Cleaning', 'price': 75.0, 'cat': 'house-cleaning', 'type': PricingType.FIXED, 'dur': 300},
                ]
            },
            # 8. Pest Control Specialist
            {
                'name': 'Sultana Parveen',
                'email': 'sultana.pest@gmail.com',
                'phone': '+8801988990011',
                'avatarUrl': '',
                'bio': 'Certified eco-friendly pest controller. Odorless gel for German cockroaches, termite wood drill barrier, bedbug heat/spray treatments, and rodent baits.',
                'experienceYears': 8,
                'skills': ['Cockroach Gel Treatment', 'Termite Protection', 'Bedbug Eradication', 'Rodent Baiting', 'Eco-safe Fumigation'],
                'serviceRadiusKm': 25.0,
                'latitude': 23.7772,
                'longitude': 90.4194,
                'addressText': 'Merul Badda',
                'city': 'Dhaka',
                'hourlyRate': 35.0,
                'emergencyAvailable': False,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'pest-control',
                'services': [
                    {'title': 'Kitchen & Flat Cockroach Gel Treatment', 'price': 30.0, 'cat': 'pest-control', 'type': PricingType.FIXED, 'dur': 60},
                    {'title': 'Complete Home Bedbug & Termite Treatment', 'price': 55.0, 'cat': 'pest-control', 'type': PricingType.FIXED, 'dur': 120},
                ]
            },
            # 9. All-Round Handyman & General Fixes
            {
                'name': 'Delwar Hossain',
                'email': 'delwar.handyman@gmail.com',
                'phone': '+8801699001122',
                'avatarUrl': '',
                'bio': 'Jack of all household trades! Precision hammer-drilling in reinforced concrete, mirror & TV wall mounts, curtain track hanging, and general quick repairs.',
                'experienceYears': 10,
                'skills': ['Concrete Drilling', 'TV Wall Mount', 'Curtain Rods', 'Door Closers', 'Tile Grouting', 'Quick Fixes'],
                'serviceRadiusKm': 18.0,
                'latitude': 23.7780,
                'longitude': 90.3800,
                'addressText': 'Agargaon Taltola',
                'city': 'Dhaka',
                'hourlyRate': 25.0,
                'emergencyAvailable': True,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'handyman-repairs',
                'services': [
                    {'title': 'Precision Drilling: Wall Mounts, Mirrors & Paintings', 'price': 20.0, 'cat': 'handyman-repairs', 'type': PricingType.FIXED, 'dur': 60},
                    {'title': 'Curtain Rods & Window Blind Fitting', 'price': 22.0, 'cat': 'handyman-repairs', 'type': PricingType.FIXED, 'dur': 60},
                ]
            },
            # 10. Solar & Backup Power Specialist
            {
                'name': 'Mahmudur Rahman',
                'email': 'mahmud.volt@gmail.com',
                'phone': '+8801933445588',
                'avatarUrl': '',
                'bio': 'Solar power & hybrid IPS battery specialist. High efficiency inverter installations, solar panel cleaning, battery electrolyte checks, and generator changeovers.',
                'experienceYears': 10,
                'skills': ['Solar Inverters', 'IPS Batteries', 'Generator ATS', 'Load Balancing', 'Battery Bank Maintenance'],
                'serviceRadiusKm': 25.0,
                'latitude': 23.7461,
                'longitude': 90.3742,
                'addressText': 'Road 8A, Dhanmondi',
                'city': 'Dhaka',
                'hourlyRate': 40.0,
                'emergencyAvailable': False,
                'verificationStatus': VerificationStatus.APPROVED,
                'primaryCategory': 'electrical-services',
                'services': [
                    {'title': 'Hybrid Solar & IPS Inverter Setup', 'price': 90.0, 'cat': 'electrical-services', 'type': PricingType.FIXED, 'dur': 240},
                    {'title': 'IPS Battery Health & Distilled Water Servicing', 'price': 25.0, 'cat': 'electrical-services', 'type': PricingType.FIXED, 'dur': 60},
                ]
            },
        ]

        electrician_profiles = []
        for s in electrician_seeds:
            user, created = User.objects.get_or_create(
                email=s['email'],
                defaults={
                    'name': s['name'],
                    'phone': s['phone'],
                    'avatarUrl': s['avatarUrl'],
                    'role': User.Role.ELECTRICIAN,
                    'isVerified': True
                }
            )
            if created:
                user.set_password(os.environ.get('SEED_DEMO_PASSWORD', 'Electrician@123'))
                user.save()

            profile, _ = ElectricianProfile.objects.update_or_create(
                user=user,
                defaults={
                    'bio': s['bio'],
                    'experienceYears': s['experienceYears'],
                    'skills': s['skills'],
                    'serviceRadiusKm': s['serviceRadiusKm'],
                    'latitude': s['latitude'],
                    'longitude': s['longitude'],
                    'addressText': s['addressText'],
                    'city': s['city'],
                    'hourlyRate': s['hourlyRate'],
                    'emergencyAvailable': s['emergencyAvailable'],
                    'verificationStatus': s['verificationStatus'],
                    'rejectionReason': s.get('rejectionReason'),
                    'isOnline': True,
                    'portfolioPhotos': []
                }
            )

            # Availability slots (Monday-Friday 09:00 - 18:00)
            if not profile.availabilitySlots.exists():
                for day in range(1, 6):
                    AvailabilitySlot.objects.create(
                        electricianProfile=profile,
                        dayOfWeek=day,
                        startTime="09:00",
                        endTime="18:00",
                        isActive=True
                    )

            # Verification documents
            if not profile.documents.exists():
                VerificationDocument.objects.create(
                    electricianProfile=profile,
                    documentType=DocumentType.TRADE_LICENSE,
                    documentUrl='',
                    documentNumber=f"LIC-BD-{s['experienceYears']}982",
                    verificationStatus=s['verificationStatus']
                )

            # Services
            if s['verificationStatus'] == VerificationStatus.APPROVED:
                if s.get('services'):
                    for srv in s['services']:
                        cat_obj = cat_map.get(srv['cat'], categories[0])
                        Service.objects.get_or_create(
                            electricianProfile=profile,
                            category=cat_obj,
                            title=srv['title'],
                            defaults={
                                'description': f"Professional verified household service provided by {profile.user.name}",
                                'pricingType': srv.get('type', PricingType.FIXED),
                                'basePrice': srv['price'],
                                'estimatedDurationMin': srv.get('dur', 60),
                            }
                        )

            electrician_profiles.append(profile)

        self.stdout.write(self.style.SUCCESS(f'✅ {len(electrician_profiles)} Electricians seeded.'))

        # 4. Create 10 Customers
        customer_seeds = [
            {'name': 'Arif Chowdhury', 'email': 'arif.chowdhury@gmail.com', 'phone': '+8801711122233', 'lat': 23.7925, 'lng': 90.4078, 'street': 'House 42, Road 12, Gulshan 1'},
            {'name': 'Nusrat Jahan', 'email': 'nusrat.jahan@gmail.com', 'phone': '+8801822233344', 'lat': 23.8710, 'lng': 90.4010, 'street': 'House 14, Sector 3, Uttara'},
            {'name': 'Tanvir Ahmed', 'email': 'tanvir.ahmed@gmail.com', 'phone': '+8801933344455', 'lat': 23.7480, 'lng': 90.3750, 'street': 'Apartment 5B, Road 6, Dhanmondi'},
            {'name': 'Sabrina Rahman', 'email': 'sabrina.r@gmail.com', 'phone': '+8801644455566', 'lat': 23.8230, 'lng': 90.4280, 'street': 'Plot 210, Road 4, Bashundhara'},
            {'name': 'Imtiaz Hasan', 'email': 'imtiaz.hasan@gmail.com', 'phone': '+8801755566677', 'lat': 23.7780, 'lng': 90.4210, 'street': 'House 8, Middle Badda'},
            {'name': 'Sadia Afreen', 'email': 'sadia.afreen@gmail.com', 'phone': '+8801866677788', 'lat': 23.7940, 'lng': 90.4070, 'street': 'Road 11, Block D, Banani'},
            {'name': 'Faisal Karim', 'email': 'faisal.karim@gmail.com', 'phone': '+8801977788899', 'lat': 23.8050, 'lng': 90.3700, 'street': 'Section 6, Mirpur'},
            {'name': 'Mehnaz Parveen', 'email': 'mehnaz.p@gmail.com', 'phone': '+8801688899900', 'lat': 23.7340, 'lng': 90.3860, 'street': 'Lalbagh Road'},
            {'name': 'Rashid Khan', 'email': 'rashid.khan@gmail.com', 'phone': '+8801799900011', 'lat': 23.7800, 'lng': 90.4000, 'street': 'Mohakhali DOHS'},
            {'name': 'Zarin Tasnim', 'email': 'zarin.tasnim@gmail.com', 'phone': '+8801811122299', 'lat': 23.7510, 'lng': 90.3940, 'street': 'Tejgaon Farmgate'},
        ]

        customers = []
        for c in customer_seeds:
            cust, created = User.objects.get_or_create(
                email=c['email'],
                defaults={
                    'name': c['name'],
                    'phone': c['phone'],
                    'role': User.Role.CUSTOMER,
                    'isVerified': True,
                    'avatarUrl': ''
                }
            )
            if created:
                cust.set_password(os.environ.get('SEED_DEMO_PASSWORD', 'Customer@123'))
                cust.save()

            Address.objects.get_or_create(
                user=cust,
                isDefault=True,
                defaults={
                    'label': 'Home',
                    'street': c['street'],
                    'city': 'Dhaka',
                    'latitude': c['lat'],
                    'longitude': c['lng'],
                }
            )
            customers.append(cust)

        self.stdout.write(self.style.SUCCESS(f'✅ {len(customers)} Customers seeded.'))

        # 5. Create Sample Bookings, Invoices, Payments, Reviews
        approved = [e for e in electrician_profiles if e.verificationStatus == VerificationStatus.APPROVED]
        if approved and customers:
            # Booking 1: COMPLETED with Review, Invoice & Payment
            b1, _ = Booking.objects.get_or_create(
                bookingNumber='VF-2026-1001',
                defaults={
                    'customer': customers[0],
                    'electrician': approved[0],
                    'status': BookingStatus.COMPLETED,
                    'type': BookingType.DIRECT,
                    'isEmergency': True,
                    'problemDescription': 'Frequent breaker trip in the kitchen whenever microwave and induction run together. Smelled hot plastic.',
                    'scheduledAt': timezone.now() - timedelta(days=4),
                    'estimatedDurationMin': 90,
                    'addressStreet': 'House 42, Road 12, Gulshan 1',
                    'addressCity': 'Dhaka',
                    'addressLat': 23.7925,
                    'addressLng': 90.4078,
                    'customerPhone': customers[0].phone or '+8801711122233',
                    'electricianPhone': approved[0].user.phone,
                }
            )

            BookingPhoto.objects.get_or_create(
                booking=b1,
                defaults={
                    'photoUrl': '',
                    'caption': 'Breaker box showing charred neutral connector'
                }
            )

            # Booking 1 Invoice (Commission model: Customer pays 500, 10% commission 50 deducted, provider net 450)
            inv1, _ = Invoice.objects.get_or_create(
                booking=b1,
                defaults={
                    'invoiceNumber': 'INV-2026-001',
                    'electrician': approved[0],
                    'customer': customers[0],
                    'laborCost': 350.0,
                    'partsCost': 150.0,
                    'tax': 0.0,
                    'platformFee': 50.0,
                    'totalAmount': 500.0,
                    'status': InvoiceStatus.PAID,
                    'items': [
                        {'description': 'Emergency Diagnostic & Wiring Labor', 'cost': 350.0},
                        {'description': 'Siemens Dual Pole RCBO 32A Breaker', 'cost': 150.0}
                    ]
                }
            )

            # Payment
            pay1, _ = Payment.objects.get_or_create(
                booking=b1,
                defaults={
                    'invoice': inv1,
                    'customer': customers[0],
                    'amount': 500.0,
                    'currency': 'BDT',
                    'method': PaymentMethod.ONLINE_SANDBOX,
                    'status': PaymentStatus.COMPLETED,
                    'transactionId': 'TXN-2026-0001'
                }
            )

            from invoices.models import CommissionLedger, CommissionStatus
            CommissionLedger.objects.get_or_create(
                payment=pay1,
                defaults={
                    'booking': b1,
                    'invoice': inv1,
                    'electrician': approved[0],
                    'customer': customers[0],
                    'grossAmount': float(inv1.totalAmount),
                    'commissionRate': 0.10,
                    'commissionAmount': float(inv1.platformFee),
                    'netPayout': round(max(0.0, float(inv1.totalAmount) - float(inv1.platformFee)), 2),
                    'paymentMethod': 'ONLINE_SANDBOX',
                    'isLegacy': False,
                    'status': CommissionStatus.DEDUCTED,
                }
            )

            # Review
            Review.objects.get_or_create(
                booking=b1,
                defaults={
                    'customer': customers[0],
                    'electrician': approved[0],
                    'rating': 5,
                    'comment': 'Tariqul arrived in 25 minutes! Replaced our burnt kitchen breaker, re-crimped the loose neutral line, and tested full appliance load. Highly recommended!',
                    'replyComment': 'Glad to assist you, Arif! Remember to check other circuit breakers next year.'
                }
            )

            # Booking 2: IN_PROGRESS
            Booking.objects.get_or_create(
                bookingNumber='VF-2026-1002',
                defaults={
                    'customer': customers[1],
                    'electrician': approved[1],
                    'status': BookingStatus.IN_PROGRESS,
                    'type': BookingType.DIRECT,
                    'isEmergency': False,
                    'problemDescription': 'Level 2 EV fast charger installation in private garage.',
                    'scheduledAt': timezone.now() - timedelta(hours=2),
                    'estimatedDurationMin': 180,
                    'addressStreet': 'House 14, Sector 3, Uttara',
                    'addressCity': 'Dhaka',
                    'addressLat': 23.8710,
                    'addressLng': 90.4010,
                    'customerPhone': customers[1].phone or '+8801822233344',
                    'electricianPhone': approved[1].user.phone,
                }
            )

            # Booking 3: OPEN_REQUEST
            b3, _ = Booking.objects.get_or_create(
                bookingNumber='VF-2026-1003',
                defaults={
                    'customer': customers[2],
                    'status': BookingStatus.PENDING,
                    'type': BookingType.OPEN_REQUEST,
                    'isEmergency': False,
                    'problemDescription': 'Need complete IPS inverter and 4 battery bank rewiring in Dhanmondi residence.',
                    'scheduledAt': timezone.now() + timedelta(days=1),
                    'estimatedDurationMin': 120,
                    'addressStreet': 'Apartment 5B, Road 6, Dhanmondi',
                    'addressCity': 'Dhaka',
                    'addressLat': 23.7480,
                    'addressLng': 90.3750,
                    'customerPhone': customers[2].phone or '+8801933344455',
                }
            )

            # Quote on Booking 3
            Quote.objects.get_or_create(
                booking=b3,
                electrician=approved[2],
                defaults={
                    'estimatedPrice': 110.0,
                    'laborCost': 60.0,
                    'partsCost': 50.0,
                    'estimatedDurationMin': 120,
                    'note': 'Can visit tomorrow 10 AM. Will supply heavy copper battery cables.',
                    'status': QuoteStatus.PENDING
                }
            )

            self.stdout.write(self.style.SUCCESS('✅ Sample Bookings, Invoices, Payments, Quotes, and Reviews seeded.'))

        self.stdout.write(self.style.SUCCESS('🎉 VoltFix Django Database successfully seeded! Ready for development.'))
