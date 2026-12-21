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
            bio_lower = (profile.bio or '').lower()
            if 'carpenter' in bio_lower:
                new_skills = [s for s in skills if 'pest' not in s.lower()]
            elif 'electric' in bio_lower:
                new_skills = [
                    s for s in skills
                    if 'concrete' not in s.lower() and 'tv mounting' not in s.lower()
                ]
            if new_skills != skills:
                profile.skills = new_skills
                profile.save(update_fields=['skills'])
                skill_fixes += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'SQA data fix complete: {updated_rates} hourlyRates, {updated_services} service prices, '
                f'{cat_fixed} category typo, {name_fixes} capitalized names, {skill_fixes} skill lists.'
            )
        )
