from rest_framework import serializers
from django.utils import timezone
from .models import Store, Listing, Reservation
from .enums import ListingStatus, ReservationStatus

class StoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = Store
        fields = ['id', 'name', 'latitude', 'longitude', 'created_at', 'updated_at']


class ListingSerializer(serializers.ModelSerializer):
    category = serializers.CharField(source='unit.category', read_only=True)
    store = StoreSerializer(source='unit.store', read_only=True)
    current_reservation = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = [
            'id', 
            'title', 
            'price_cents', 
            'category', 
            'store', 
            'status', 
            'current_reservation', 
            'created_at', 
            'updated_at'
        ]

    def get_current_reservation(self, obj):
        if obj.status == ListingStatus.RESERVED.value:
            res = Reservation.objects.filter(listing=obj, status=ReservationStatus.ACTIVE.value).first()
            if res:
                return {
                    'buyer_id': str(res.buyer_id),
                    'expires_at': res.expires_at.isoformat(),
                    'time_remaining_seconds': max(0, int((res.expires_at - timezone.now()).total_seconds()))
                }
        return None


class ReservationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reservation
        fields = ['id', 'listing', 'buyer', 'status', 'idempotency_key', 'expires_at', 'created_at', 'updated_at']
