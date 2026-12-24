import uuid
from django.db import models
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager

class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('Email address is required')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', User.Role.ADMIN)
        extra_fields.setdefault('isVerified', True)
        return self.create_user(email, password, **extra_fields)

class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        CUSTOMER = 'CUSTOMER', 'Customer'
        SERVICE_PROVIDER = 'SERVICE_PROVIDER', 'Service Provider'
        ADMIN = 'ADMIN', 'Admin'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True, db_index=True)
    phone = models.CharField(max_length=50, blank=True, null=True)
    avatarUrl = models.CharField(max_length=500, blank=True, null=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CUSTOMER, db_index=True)
    isVerified = models.BooleanField(default=False)
    verificationToken = models.CharField(max_length=255, blank=True, null=True)
    resetPasswordToken = models.CharField(max_length=255, blank=True, null=True)
    resetPasswordExpires = models.DateTimeField(blank=True, null=True)
    isActive = models.BooleanField(default=True)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    # Django admin/auth compatibility
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['name']

    class Meta:
        db_table = 'users'
        verbose_name = 'User'
        verbose_name_plural = 'Users'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.name} ({self.email}) - {self.role}"

    @property
    def is_admin(self):
        return self.role == self.Role.ADMIN

    @property
    def is_service_provider(self):
        return self.role == self.Role.SERVICE_PROVIDER

    @property
    def is_electrician(self):
        return self.is_service_provider

    @property
    def is_customer(self):
        return self.role == self.Role.CUSTOMER

    def save(self, *args, **kwargs):
        # Sync Django is_staff/is_active
        if self.role == self.Role.ADMIN:
            self.is_staff = True
        self.is_active = self.isActive
        super().save(*args, **kwargs)

class Address(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='addresses')
    label = models.CharField(max_length=100, default='Home')
    street = models.CharField(max_length=255)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100, blank=True, null=True)
    zipCode = models.CharField(max_length=20, blank=True, null=True)
    latitude = models.FloatField()
    longitude = models.FloatField()
    isDefault = models.BooleanField(default=False)
    createdAt = models.DateTimeField(auto_now_add=True)
    updatedAt = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'addresses'
        verbose_name = 'Address'
        verbose_name_plural = 'Addresses'

    def __str__(self):
        return f"{self.label}: {self.street}, {self.city}"

class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=255)
    message = models.TextField()
    type = models.CharField(max_length=50, default='SYSTEM')
    entityId = models.CharField(max_length=255, blank=True, null=True)
    entityType = models.CharField(max_length=50, blank=True, null=True)
    isRead = models.BooleanField(default=False)
    readAt = models.DateTimeField(blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        verbose_name = 'Notification'
        verbose_name_plural = 'Notifications'
        ordering = ['-createdAt']

    def __str__(self):
        return f"[{self.type}] {self.title} -> {self.user.name}"

class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    action = models.CharField(max_length=100)
    entityType = models.CharField(max_length=100)
    entityId = models.CharField(max_length=255, blank=True, null=True)
    details = models.JSONField(blank=True, null=True)
    ipAddress = models.GenericIPAddressField(blank=True, null=True)
    userAgent = models.CharField(max_length=500, blank=True, null=True)
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'audit_logs'
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'
        ordering = ['-createdAt']

    def __str__(self):
        return f"{self.createdAt:%Y-%m-%d %H:%M} | {self.action} | {self.entityType}"


class RevokedToken(models.Model):
    jti = models.CharField(max_length=128, unique=True, db_index=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='revoked_tokens', null=True, blank=True)
    expiresAt = models.DateTimeField()
    createdAt = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'revoked_tokens'
        verbose_name = 'Revoked Token'
        verbose_name_plural = 'Revoked Tokens'

    def __str__(self):
        return f"Revoked {self.jti}"
