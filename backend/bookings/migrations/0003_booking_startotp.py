from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('bookings', '0002_booking_estimatedprice'),
    ]

    operations = [
        migrations.AddField(
            model_name='booking',
            name='startOtp',
            field=models.CharField(blank=True, max_length=6, null=True),
        ),
    ]
