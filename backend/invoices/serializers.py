from rest_framework import serializers
from django.conf import settings
from accounts.serializers import UserSerializer
from electricians.serializers import ElectricianProfileSerializer
from .models import Invoice, Payment, CommissionLedger

class InvoiceSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)
    electrician = ElectricianProfileSerializer(read_only=True)
    netPayout = serializers.SerializerMethodField()
    commissionRate = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            'id', 'invoiceNumber', 'booking_id', 'electrician_id', 'electrician',
            'customer_id', 'customer', 'laborCost', 'partsCost', 'tax',
            'platformFee', 'totalAmount', 'netPayout', 'commissionRate', 'items', 'notes', 'status',
            'approvedAt', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'invoiceNumber', 'createdAt', 'updatedAt']

    def get_netPayout(self, instance):
        gross = float(instance.totalAmount or 0.0)
        fee = float(instance.platformFee or 0.0)
        return round(max(0.0, gross - fee), 2)

    def get_commissionRate(self, instance):
        return getattr(settings, 'PLATFORM_COMMISSION_RATE', 0.10)

class PaymentSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)

    class Meta:
        model = Payment
        fields = '__all__'
        read_only_fields = ['id', 'createdAt', 'updatedAt']

class CommissionLedgerSerializer(serializers.ModelSerializer):
    bookingNumber = serializers.CharField(source='booking.bookingNumber', read_only=True)
    bookingId = serializers.UUIDField(source='booking_id', read_only=True)
    providerName = serializers.CharField(source='electrician.user.name', read_only=True)
    customerName = serializers.CharField(source='customer.name', read_only=True)

    class Meta:
        model = CommissionLedger
        fields = [
            'id', 'bookingId', 'bookingNumber', 'providerName', 'customerName',
            'grossAmount', 'commissionRate', 'commissionAmount', 'netPayout',
            'paymentMethod', 'status', 'createdAt', 'updatedAt'
        ]
