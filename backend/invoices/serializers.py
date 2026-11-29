from rest_framework import serializers
from accounts.serializers import UserSerializer
from electricians.serializers import ElectricianProfileSerializer
from .models import Invoice, Payment

class InvoiceSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)
    electrician = ElectricianProfileSerializer(read_only=True)

    class Meta:
        model = Invoice
        fields = [
            'id', 'invoiceNumber', 'booking_id', 'electrician_id', 'electrician',
            'customer_id', 'customer', 'laborCost', 'partsCost', 'tax',
            'platformFee', 'totalAmount', 'items', 'notes', 'status',
            'approvedAt', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'invoiceNumber', 'createdAt', 'updatedAt']

class PaymentSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)

    class Meta:
        model = Payment
        fields = '__all__'
        read_only_fields = ['id', 'createdAt', 'updatedAt']
