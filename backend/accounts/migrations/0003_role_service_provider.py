from django.db import migrations, models


def migrate_role_to_service_provider(apps, schema_editor):
    User = apps.get_model('accounts', 'User')
    User.objects.filter(role='ELECTRICIAN').update(role='SERVICE_PROVIDER')


def reverse_role_to_electrician(apps, schema_editor):
    User = apps.get_model('accounts', 'User')
    User.objects.filter(role='SERVICE_PROVIDER').update(role='ELECTRICIAN')


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0002_revokedtoken'),
    ]

    operations = [
        migrations.AlterField(
            model_name='user',
            name='role',
            field=models.CharField(
                choices=[
                    ('CUSTOMER', 'Customer'),
                    ('SERVICE_PROVIDER', 'Service Provider'),
                    ('ADMIN', 'Admin'),
                ],
                db_index=True,
                default='CUSTOMER',
                max_length=20,
            ),
        ),
        migrations.RunPython(migrate_role_to_service_provider, reverse_role_to_electrician),
    ]
