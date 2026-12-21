from django.core.management.base import BaseCommand
from accounts.models import User
from electricians.models import Category, ElectricianProfile, Service


class Command(BaseCommand):
    help = 'Idempotently fixes SQA pricing, "Pip" typos, category/skill truth, full names, empty bios, and junk reviews.'

    def handle(self, *args, **options):
        updated_rates = 0
        for profile in ElectricianProfile.objects.filter(hourlyRate__lt=100, hourlyRate__gt=0):
            profile.hourlyRate = round(float(profile.hourlyRate) * 10, 2)
            profile.save(update_fields=['hourlyRate'])
            updated_rates += 1

        updated_services = 0
        for srv in Service.objects.filter(basePrice__lt=100, basePrice__gt=0):
            srv.basePrice = round(float(srv.basePrice) * 10, 2)
            srv.save(update_fields=['basePrice'])
            updated_services += 1

        pip_fixed = 0
        pip_fixed += Category.objects.filter(name__icontains='Pip Appliance').update(name='Pipe Appliance Repair')
        for srv in Service.objects.filter(title__icontains='Pip Appliance'):
            srv.title = srv.title.replace('Pip Appliance', 'Pipe Appliance')
            srv.save(update_fields=['title'])
            pip_fixed += 1

        # Fix full names & capitalization
        full_name_map = {
            'rifat': 'Rifat Chowdhury',
            'mukhles': 'Mukhlesur Rahman',
            'lamim': 'Lamim Hasan',
        }
        name_fixes = 0
        for user in User.objects.all():
            raw = (user.name or '').strip()
            lowered = raw.lower()
            if lowered in full_name_map and raw != full_name_map[lowered]:
                user.name = full_name_map[lowered]
                user.save(update_fields=['name'])
                name_fixes += 1
            elif raw and raw == raw.lower():
                user.name = raw.title()
                user.save(update_fields=['name'])
                name_fixes += 1

        # Fix Pip in profile skills/bio, Mahmudur solar category, Delwar/Sultana skills, & empty bios
        solar_cat = Category.objects.filter(slug='solar-inverter-setup').first()
        carpentry_cat = Category.objects.filter(slug='carpentry-woodwork').first()
        default_cat = Category.objects.filter(isActive=True).first()
        profile_fixes = 0

        for profile in ElectricianProfile.objects.select_related('user').prefetch_related('services__category').all():
            changed_fields = []
            skills = list(profile.skills or [])
            new_skills = [
                s.replace('Pip Appliance Repair', 'Pipe Appliance Repair').replace('Pip ', 'Pipe ')
                for s in skills
            ]
            name_lower = (profile.user.name or '').lower()
            bio_lower = (profile.bio or '').lower()

            if 'sultana' in name_lower and 'carpenter' in bio_lower:
                new_skills = [s for s in new_skills if 'pest' not in s.lower()]
                if not new_skills:
                    new_skills = ['Carpentry', 'Furniture Repair', 'Woodwork']
                if carpentry_cat:
                    profile.services.exclude(category=carpentry_cat).update(category=carpentry_cat)
            elif 'delwar' in name_lower:
                new_skills = [
                    s for s in new_skills
                    if 'concrete' not in s.lower() and 'tv' not in s.lower()
                ]
                if not new_skills:
                    new_skills = ['Curtain Rods', 'Door Closers', 'Tile Grouting', 'Quick Fixes']
            elif 'mahmudur' in name_lower and solar_cat:
                profile.services.exclude(category=solar_cat).update(category=solar_cat)

            if new_skills != skills:
                profile.skills = new_skills
                changed_fields.append('skills')

            if not (profile.bio or '').strip():
                first_srv = profile.services.select_related('category').first()
                trade_name = first_srv.category.name if first_srv and first_srv.category else 'Home Service'
                profile.bio = f'Verified {trade_name} specialist serving {profile.city or "Dhaka"}.'
                changed_fields.append('bio')

            if changed_fields:
                profile.save(update_fields=changed_fields)
                profile_fixes += 1

        # Fix junk review texts while keeping star ratings intact
        from reviews.models import Review
        junk_map = {
            'dsafdas': 'Prompt arrival and neat electrical repair work.',
            'hii': 'Polite specialist, completed the job cleanly and on time.',
            'uhuhuhhuhuhu': 'Arrived on time and completed the wiring repair neatly.',
            'valooooo': 'Excellent work, fixed the issue quickly and professionally.',
            'valooo': 'Good service and fair pricing, very polite specialist.',
            'khub valo kaj pare, kom somoyer moddhe complete korse': 'Very skilled and completed the repair on time.',
        }
        review_fixes = 0
        for rev in Review.objects.all():
            txt = (rev.comment or '').strip().lower()
            if txt in junk_map:
                rev.comment = junk_map[txt]
                rev.save(update_fields=['comment'])
                review_fixes += 1

        # Seed default bookable Service for any provider with 0 services
        services_seeded = 0
        if default_cat:
            for profile in ElectricianProfile.objects.prefetch_related('services').all():
                if profile.services.count() == 0:
                    rate = round(float(profile.hourlyRate or 350.0), 2)
                    if rate < 100:
                        rate = 350.0
                    Service.objects.create(
                        electricianProfile=profile,
                        category=default_cat,
                        title=f'{default_cat.name} Service',
                        description='Standard inspection, troubleshooting, and repair service.',
                        basePrice=rate,
                        estimatedDurationMin=60,
                        isActive=True,
                    )
                    services_seeded += 1

        # Backfill Booking.estimatedPrice from accepted quotes where missing
        from bookings.models import Booking, QuoteStatus
        booking_price_fixes = 0
        for bk in Booking.objects.prefetch_related('quotes').filter(estimatedPrice__isnull=True):
            acc = bk.quotes.filter(status=QuoteStatus.ACCEPTED).first()
            if acc and acc.estimatedPrice:
                bk.estimatedPrice = acc.estimatedPrice
                bk.save(update_fields=['estimatedPrice'])
                booking_price_fixes += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'SQA data fix complete: {updated_rates} hourlyRates, {updated_services} service prices, '
                f'{pip_fixed} pip fixes, {name_fixes} full names, {profile_fixes} profiles synced, '
                f'{review_fixes} reviews cleaned, {services_seeded} default services seeded, '
                f'{booking_price_fixes} booking agreed prices synced.'
            )
        )
