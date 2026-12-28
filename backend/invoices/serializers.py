from rest_framework import serializers
from django.conf import settings
from accounts.serializers import UserSerializer
from electricians.serializers import ElectricianProfileSerializer
from .models import Invoice, Payment, CommissionLedger, WithdrawalRequest

class InvoiceSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)
    electrician = ElectricianProfileSerializer(read_only=True)
    netPayout = serializers.SerializerMethodField()
    commissionRate = serializers.SerializerMethodField()
    isLegacy = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            'id', 'invoiceNumber', 'booking_id', 'electrician_id', 'electrician',
            'customer_id', 'customer', 'laborCost', 'partsCost', 'tax',
            'platformFee', 'totalAmount', 'netPayout', 'commissionRate', 'isLegacy', 'items', 'notes', 'status',
            'approvedAt', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'invoiceNumber', 'createdAt', 'updatedAt']

    def get_netPayout(self, instance):
        gross = float(instance.totalAmount or 0.0)
        fee = float(instance.platformFee or 0.0)
        return round(max(0.0, gross - fee), 2)

    def get_commissionRate(self, instance):
        return getattr(settings, 'PLATFORM_COMMISSION_RATE', 0.10)

    def get_isLegacy(self, instance):
        subtotal = round(
            float(instance.laborCost or 0.0) + float(instance.partsCost or 0.0) + float(instance.tax or 0.0),
            2,
        )
        return subtotal > 0 and float(instance.totalAmount or 0.0) > subtotal + 0.5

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
    remainingDue = serializers.SerializerMethodField()
    paidAmount = serializers.FloatField(source='settledAmount', read_only=True)
    paidAt = serializers.DateTimeField(source='settledAt', read_only=True)
    paymentMethodLabel = serializers.CharField(source='settlementMethod', read_only=True)
    paymentRef = serializers.CharField(source='settlementRef', read_only=True)
    displayStatus = serializers.SerializerMethodField()
    isPaid = serializers.SerializerMethodField()

    class Meta:
        model = CommissionLedger
        fields = [
            'id', 'bookingId', 'bookingNumber', 'providerName', 'customerName',
            'grossAmount', 'commissionRate', 'commissionAmount', 'settledAmount', 'paidAmount', 'remainingDue',
            'netPayout', 'paymentMethod', 'isLegacy', 'status', 'displayStatus', 'isPaid',
            'settledAt', 'paidAt', 'settlementMethod', 'paymentMethodLabel',
            'settlementRef', 'paymentRef', 'createdAt', 'updatedAt'
        ]

    def get_remainingDue(self, instance):
        if instance.status != 'DUE':
            return 0.0
        return round(max(0.0, float(instance.commissionAmount or 0.0) - float(instance.settledAmount or 0.0)), 2)

    def get_displayStatus(self, instance):
        return 'PAID' if instance.status == 'SETTLED' else instance.status

    def get_isPaid(self, instance):
        return instance.status == 'SETTLED'


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    methodLabel = serializers.SerializerMethodField()
    maskedAccount = serializers.SerializerMethodField()
    reviewedByName = serializers.SerializerMethodField()

    class Meta:
        model = WithdrawalRequest
        fields = [
            'id', 'referenceCode', 'amount', 'nettedDueAmount', 'method', 'methodLabel',
            'accountNumber', 'maskedAccount', 'status', 'payoutTransactionId',
            'reviewNote', 'reviewedByName', 'reviewedAt', 'createdAt',
        ]
        read_only_fields = fields

    def get_methodLabel(self, instance):
        return instance.get_method_display()

    def get_maskedAccount(self, instance):
        raw = str(instance.accountNumber or '')
        digits = ''.join(ch for ch in raw if ch.isdigit())
        if len(digits) >= 4:
            return f'••••{digits[-4:]}'
        return raw

    def get_reviewedByName(self, instance):
        return instance.reviewedBy.name if instance.reviewedBy else None
