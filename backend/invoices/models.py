import uuid
from django.db import models
from django.conf import settings
from django.utils import timezone
from bookings.models import Booking
from electricians.models import ElectricianProfile

class InvoiceStatus(models.TextChoices):
    ISSUED = 'ISSUED', 'Issued'
    APPROVED = 'APPROVED', 'Approved'
    PAID = 'PAID', 'Paid'
    DISPUTED = 'DISPUTED', 'Disputed'

class PaymentMethod(models.TextChoices):
    CASH = 'CASH', 'Cash on Service'
    COD = 'COD', 'Cash on Delivery'
    MOBILE_BANKING = 'MOBILE_BANKING', 'Mobile Banking (MFS)'
    BKASH = 'BKASH', 'bKash'
    NAGAD = 'NAGAD', 'Nagad'
    ROCKET = 'ROCKET', 'Rocket'
    CARD = 'CARD', 'Credit / Debit Card'
    SSLCOMMERZ = 'SSLCOMMERZ', 'SSLCommerz Gateway'
    ONLINE_SANDBOX = 'ONLINE_SANDBOX', 'Online Sandbox'
    WALLET = 'WALLET', 'Digital Wallet'

class PaymentStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    COMPLETED = 'COMPLETED', 'Completed'
    FAILED = 'FAILED', 'Failed'
    REFUNDED = 'REFUNDED', 'Refunded'

def generate_invoice_number():
    return f"INV-{timezone.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"

class Invoice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    invoiceNumber = models.CharField(max_length=50, unique=True, default=generate_invoice_number)
    booking = models.OneToOneField(Booking, on_delete=models.CASCADE, related_name='invoice')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.RESTRICT, related_name='invoices')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='customerInvoices')
    laborCost = models.FloatField(default=0.0)
    partsCost = models.FloatField(default=0.0)
    tax = models.FloatField(default=0.0)
    platformFee = models.FloatField(default=0.0)
    commissionRate = models.FloatField(blank=True, null=True)
    totalAmount = models.FloatField()
    items = models.JSONField(blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=InvoiceStatus.choices, default=InvoiceStatus.ISSUED)
    approvedAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'invoices'
        verbose_name = 'Invoice'
        verbose_name_plural = 'Invoices'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.invoiceNumber} (${self.totalAmount}) - {self.status}"

class Payment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='payments')
    invoice = models.ForeignKey(Invoice, on_delete=models.SET_NULL, null=True, blank=True, related_name='payments')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='payments')
    amount = models.FloatField()
    currency = models.CharField(max_length=10, default='BDT')
    method = models.CharField(max_length=30, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    transactionId = models.CharField(max_length=100, blank=True, null=True)
    idempotencyKey = models.CharField(max_length=100, unique=True, blank=True, null=True)
    receiptUrl = models.CharField(max_length=500, blank=True, null=True)
    metadata = models.JSONField(blank=True, null=True)
    acknowledgedAt = models.DateTimeField(blank=True, null=True)
    acknowledgedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='acknowledgedPayments')
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payments'
        verbose_name = 'Payment'
        verbose_name_plural = 'Payments'
        ordering = ['-createdAt']

    def __str__(self):
        return f"Payment ${self.amount} ({self.status}) for {self.booking.bookingNumber}"


class CommissionStatus(models.TextChoices):
    DEDUCTED = 'DEDUCTED', 'Deducted'
    DUE = 'DUE', 'Due'
    SETTLED = 'SETTLED', 'Settled'
    WAIVED = 'WAIVED', 'Waived'
    REVERSED = 'REVERSED', 'Reversed'


class CommissionLedger(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name='commissionEntries')
    invoice = models.ForeignKey(Invoice, on_delete=models.SET_NULL, null=True, blank=True, related_name='commissionEntries')
    payment = models.OneToOneField(Payment, on_delete=models.SET_NULL, null=True, blank=True, related_name='commissionEntry')
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.RESTRICT, related_name='commissionEntries')
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='customerCommissionEntries')
    grossAmount = models.FloatField()
    commissionRate = models.FloatField(default=0.10)
    commissionAmount = models.FloatField()
    settledAmount = models.FloatField(default=0.0)
    walletSettledAmount = models.FloatField(default=0.0)
    netPayout = models.FloatField()
    paymentMethod = models.CharField(max_length=30, default='ONLINE')
    isLegacy = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=CommissionStatus.choices, default=CommissionStatus.DEDUCTED, db_index=True)
    settledAt = models.DateTimeField(blank=True, null=True)
    settlementMethod = models.CharField(max_length=30, blank=True, null=True)
    settlementRef = models.CharField(max_length=120, blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'commission_ledger'
        verbose_name = 'Commission Ledger Entry'
        verbose_name_plural = 'Commission Ledger'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.booking.bookingNumber} · ৳{self.commissionAmount:.0f} ({self.status})"


class WithdrawalMethod(models.TextChoices):
    BKASH = 'BKASH', 'bKash'
    NAGAD = 'NAGAD', 'Nagad'
    ROCKET = 'ROCKET', 'Rocket'


class WithdrawalStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    COMPLETED = 'COMPLETED', 'Completed'
    FAILED = 'FAILED', 'Failed'


class WithdrawalRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    referenceCode = models.CharField(max_length=50, unique=True)
    electrician = models.ForeignKey(ElectricianProfile, on_delete=models.RESTRICT, related_name='withdrawals')
    amount = models.FloatField()
    nettedDueAmount = models.FloatField(default=0.0)
    method = models.CharField(max_length=20, choices=WithdrawalMethod.choices, default=WithdrawalMethod.BKASH)
    accountNumber = models.CharField(max_length=30)
    status = models.CharField(max_length=20, choices=WithdrawalStatus.choices, default=WithdrawalStatus.PENDING, db_index=True)
    payoutTransactionId = models.CharField(max_length=120, blank=True, null=True)
    reviewNote = models.TextField(blank=True, null=True)
    reviewedBy = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviewedWithdrawals')
    reviewedAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'withdrawal_requests'
        verbose_name = 'Provider Withdrawal'
        verbose_name_plural = 'Provider Withdrawals'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.referenceCode} · ৳{self.amount:.0f} ({self.method})"


class SystemSettings(models.Model):
    key = models.CharField(max_length=32, unique=True, default='default')
    commissionPercentage = models.FloatField(default=10.0)
    minOnlineWithdraw = models.FloatField(default=0.0)
    dailyMaxOnlineWithdraw = models.FloatField(default=5000.0)
    blockMultiplePendingWithdrawals = models.BooleanField(default=True)
    commissionDueLimit = models.FloatField(default=500.0)
    dueGraceHours = models.FloatField(default=168.0)
    updatedBy = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updatedSystemSettings',
    )
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'system_settings'
        verbose_name = 'System Settings'
        verbose_name_plural = 'System Settings'

    def __str__(self):
        return f"VoltFix System Settings ({self.commissionPercentage:g}% comm)"
