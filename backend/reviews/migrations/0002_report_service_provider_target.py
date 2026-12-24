from django.db import migrations, models


def migrate_report_target_type(apps, schema_editor):
    Report = apps.get_model('reviews', 'Report')
    Report.objects.filter(targetType='ELECTRICIAN').update(targetType='SERVICE_PROVIDER')


def reverse_report_target_type(apps, schema_editor):
    Report = apps.get_model('reviews', 'Report')
    Report.objects.filter(targetType='SERVICE_PROVIDER').update(targetType='ELECTRICIAN')


class Migration(migrations.Migration):

    dependencies = [
        ('reviews', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='report',
            name='targetType',
            field=models.CharField(
                choices=[
                    ('REVIEW', 'Review'),
                    ('USER', 'User'),
                    ('SERVICE_PROVIDER', 'Service Provider'),
                    ('BOOKING', 'Booking'),
                ],
                default='REVIEW',
                max_length=30,
            ),
        ),
        migrations.RunPython(migrate_report_target_type, reverse_report_target_type),
    ]
