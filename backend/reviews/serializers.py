from rest_framework import serializers
from accounts.serializers import PublicUserSerializer
from .models import Review, Dispute, Report

class ReviewSerializer(serializers.ModelSerializer):
    customer = PublicUserSerializer(read_only=True)

    class Meta:
        model = Review
        fields = '__all__'
        read_only_fields = ['id', 'customer', 'createdAt', 'updatedAt']

class DisputeSerializer(serializers.ModelSerializer):
    raisedByName = serializers.CharField(source='raisedBy.name', read_only=True)
    bookingNumber = serializers.CharField(source='booking.bookingNumber', read_only=True)

    class Meta:
        model = Dispute
        fields = '__all__'
        read_only_fields = ['id', 'raisedBy', 'createdAt', 'updatedAt']

class ReportSerializer(serializers.ModelSerializer):
    reporterName = serializers.CharField(source='reporter.name', read_only=True)

    class Meta:
        model = Report
        fields = '__all__'
        read_only_fields = ['id', 'reporter', 'createdAt', 'updatedAt']
