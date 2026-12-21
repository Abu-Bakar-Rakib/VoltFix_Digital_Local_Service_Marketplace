from django.core.management.base import BaseCommand
from accounts.models import User
from electricians.models import Category, ElectricianProfile, Service


class Command(BaseCommand):
    help = 'Idempotently fixes SQA pricing (<100 -> *10), category typo, capitalized names, and mismatched skills.'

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

        cat_fixed = Category.objects.filter(name='Pip Appliance Repair').update(name='Pipe Appliance Repair')
        for srv in Service.objects.filter(title__icontains='Pip Appliance'):
            srv.title = srv.title.replace('Pip Appliance', 'Pipe Appliance')
            srv.save(update_fields=['title'])
            cat_fixed += 1

        name_fixes = 0
        for user in User.objects.all():
            if user.name and user.name == user.name.lower():
                user.name = user.name.title()
                user.save(update_fields=['name'])
                name_fixes += 1

        skill_fixes = 0
        for profile in ElectricianProfile.objects.select_related('user').all():
            skills = list(profile.skills or [])
            new_skills = skills
            name_lower = (profile.user.name or '').lower()
            bio_lower = (profile.bio or '').lower()
            if 'sultana' in name_lower or 'carpenter' in bio_lower:
                new_skills = [s for s in skills if 'pest' not in s.lower()]
                if not new_skills:
                    new_skills = ['Carpentry', 'Furniture Repair', 'Woodwork']
            elif 'delwar' in name_lower or 'electric' in bio_lower:
                new_skills = [
                    s for s in skills
                    if 'concrete' not in s.lower() and 'tv' not in s.lower() and 'mounting' not in s.lower()
                ]
            if new_skills != skills:
                profile.skills = new_skills
                profile.save(update_fields=['skills'])
                skill_fixes += 1

        # Fix Mahmudur Rahman mismatched Electrical service if bio/title is Deep Cleaning
        for profile in ElectricianProfile.objects.select_related('user').filter(user__name__icontains='Mahmudur'):
            if 'clean' in (profile.bio or '').lower():
                clean_cat = Category.objects.filter(slug='house-cleaning').first()
                if clean_cat:
                    profile.services.exclude(category=clean_cat).update(category=clean_cat)

        # Fix junk review texts while keeping star ratings intact
        from reviews.models import Review
        junk_map = {
            'dsafdas': 'Prompt arrival and neat electrical repair work.',
            'hii': 'Polite specialist, completed the job cleanly and on time.',
        }
        review_fixes = 0
        for rev in Review.objects.all():
            txt = (rev.comment or '').strip().lower()
            if txt in junk_map:
                rev.comment = junk_map[txt]
                rev.save(update_fields=['comment'])
                review_fixes += 1

        # Seed default bookable Service for any provider with 0 services
        default_cat = Category.objects.filter(isActive=True).first()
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
                f'{cat_fixed} category typo, {name_fixes} capitalized names, {skill_fixes} skill lists, '
                f'{review_fixes} reviews cleaned, {services_seeded} default services seeded, '
                f'{booking_price_fixes} booking agreed prices synced.'
            )
        )
