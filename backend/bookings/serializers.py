from rest_framework import serializers
from accounts.serializers import PublicUserSerializer, UserSerializer
from electricians.serializers import (
    BookingElectricianProfileSerializer,
    PublicElectricianProfileSerializer,
    ServiceSerializer,
    CategorySerializer,
)
from .models import Booking, BookingPhoto, BookingStatusHistory, Quote

class BookingPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = BookingPhoto
        fields = '__all__'

class BookingStatusHistorySerializer(serializers.ModelSerializer):
    changedByName = serializers.CharField(source='changedBy.name', read_only=True)

    class Meta:
        model = BookingStatusHistory
        fields = ['id', 'booking_id', 'fromStatus', 'toStatus', 'changedBy_id', 'changedByName', 'reason', 'metadata', 'createdAt']

class QuoteSerializer(serializers.ModelSerializer):
    electrician = PublicElectricianProfileSerializer(read_only=True)
    electricianId = serializers.UUIDField(source='electrician_id', read_only=True)
    bookingId = serializers.UUIDField(source='booking_id', read_only=True)

    class Meta:
        model = Quote
        fields = [
            'id', 'bookingId', 'electricianId', 'electrician', 'estimatedPrice',
            'laborCost', 'partsCost', 'estimatedDurationMin', 'note', 'status',
            'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'bookingId', 'electricianId', 'createdAt', 'updatedAt']

class BookingSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)
    electrician = BookingElectricianProfileSerializer(read_only=True)
    service = ServiceSerializer(read_only=True)
    category = CategorySerializer(read_only=True)
    photos = BookingPhotoSerializer(many=True, read_only=True)
    quotes = QuoteSerializer(many=True, read_only=True)
    statusHistory = BookingStatusHistorySerializer(many=True, read_only=True)
    lastMessage = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            'id', 'bookingNumber', 'customerId', 'customer', 'electricianId', 'electrician',
            'serviceId', 'service', 'categoryId', 'category', 'status', 'type',
            'isEmergency', 'problemDescription', 'scheduledAt', 'estimatedDurationMin', 'estimatedPrice',
            'addressStreet', 'addressCity', 'addressZip', 'addressLat', 'addressLng',
            'customerPhone', 'electricianPhone', 'cancellationReason', 'cancelledBy_id',
            'photos', 'quotes', 'statusHistory', 'lastMessage', 'createdAt', 'updatedAt'
        ]
        read_only_fields = ['id', 'bookingNumber', 'createdAt', 'updatedAt']

    def _is_participant_or_admin(self, instance):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if not user or not getattr(user, 'is_authenticated', False):
            return False
        if getattr(user, 'role', '') == 'ADMIN':
            return True
        if user.id == instance.customer_id:
            return True
        if instance.electrician and user.id == instance.electrician.user_id:
            return True
        return False

    def get_lastMessage(self, instance):
        if not self._is_participant_or_admin(instance):
            return None
        if hasattr(instance, 'messages'):
            msg = instance.messages.select_related('sender').order_by('-createdAt').first()
            if msg:
                return {
                    'content': msg.content,
                    'createdAt': msg.createdAt.isoformat(),
                    'senderName': msg.sender.name if msg.sender else '',
                }
        return None

    customerId = serializers.UUIDField(source='customer_id', read_only=True)
    electricianId = serializers.UUIDField(source='electrician_id', read_only=True)
    serviceId = serializers.UUIDField(source='service_id', read_only=True)
    categoryId = serializers.UUIDField(source='category_id', read_only=True)

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        # Ensure estimatedPrice always reflects accepted quote if one exists
        accepted_q = instance.quotes.filter(status='ACCEPTED').first() if hasattr(instance, 'quotes') else None
        if accepted_q and accepted_q.estimatedPrice is not None:
            ret['estimatedPrice'] = float(accepted_q.estimatedPrice)
        elif ret.get('estimatedPrice') is None:
            if instance.service and instance.service.basePrice:
                ret['estimatedPrice'] = float(instance.service.basePrice)

        is_participant = self._is_participant_or_admin(instance)
        is_confirmed = instance.status in ('ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED')

        # Strip exact contact/address/coords until booking is confirmed AND viewer is participant/admin
        if not (is_confirmed and is_participant):
            ret['addressStreet'] = '[Protected: Confirmed Bookings Only]'
            ret['addressZip'] = ''
            ret['addressLat'] = None
            ret['addressLng'] = None
            ret['customerPhone'] = '[Protected]'
            ret['electricianPhone'] = '[Protected]'
            if instance.customer:
                ret['customer'] = PublicUserSerializer(instance.customer).data
            if instance.electrician:
                ret['electrician'] = PublicElectricianProfileSerializer(instance.electrician).data

        if is_participant:
            if hasattr(instance, 'invoice') and instance.invoice:
                from invoices.serializers import InvoiceSerializer
                ret['invoice'] = InvoiceSerializer(instance.invoice).data
            else:
                ret['invoice'] = None

            from invoices.serializers import PaymentSerializer
            ret['payments'] = PaymentSerializer(instance.payments.all(), many=True).data
        else:
            ret['invoice'] = None
            ret['payments'] = []
            ret['lastMessage'] = None

        if hasattr(instance, 'review') and instance.review:
            from reviews.serializers import ReviewSerializer
            ret['review'] = ReviewSerializer(instance.review).data
        else:
            ret['review'] = None

        return ret
