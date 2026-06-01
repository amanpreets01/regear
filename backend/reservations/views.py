from datetime import timedelta
from django.db import transaction, IntegrityError
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from django_filters.rest_framework import DjangoFilterBackend
import django_filters

from .models import Listing, Reservation, Users, IdempotencyRecord
from .tasks import sweep_expired_reservations
from .enums import ListingStatus, ReservationStatus
from .serializers import ListingSerializer
import logging

logger = logging.getLogger(__name__)

class ListingFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(field_name='unit__category', lookup_expr='iexact')
    price_min = django_filters.NumberFilter(field_name='price_cents', lookup_expr='gte')
    price_max = django_filters.NumberFilter(field_name='price_cents', lookup_expr='lte')
    status = django_filters.CharFilter(field_name='status')

    class Meta:
        model = Listing
        fields = ['category', 'price_min', 'price_max', 'status']


class ListingPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class ListingListAPIView(generics.ListAPIView):
    """
    GET /api/v1/listings
    Returns a paginated, filtered list of listings using DRF Serializers and DjangoFilterBackend.
    """
    queryset = Listing.objects.select_related('unit', 'unit__store').order_by('-created_at')
    serializer_class = ListingSerializer
    pagination_class = ListingPagination
    filter_backends = [DjangoFilterBackend]
    filterset_class = ListingFilter

    def get_queryset(self):
        queryset = super().get_queryset()
        status_param = self.request.query_params.get('status')
        if not status_param:
            # By default, exclude sold items
            queryset = queryset.exclude(status=ListingStatus.SOLD.value)
        return queryset


class ReserveListingAPIView(APIView):
    """
    POST /api/v1/listings/{listing_id}/reserve
    Body: { "buyer_id": "...", "idempotency_key": "..." }
    """
    def post(self, request, listing_id):
        buyer_id = request.data.get('buyer_id')
        idempotency_key = request.data.get('idempotency_key')

        if not buyer_id or not idempotency_key:
            return Response(
                {"error": "Missing buyer_id or idempotency_key in request body"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 1. Check Idempotency Key first
        existing_record = IdempotencyRecord.objects.filter(key=idempotency_key).first()
        if existing_record:
            return Response(
                existing_record.response_body,
                status=existing_record.response_status,
                headers={"X-Cache-Lookup": "HIT"}
            )

        # Ensure buyer user exists
        try:
            buyer = Users.objects.get(pk=buyer_id)
        except (Users.DoesNotExist, ValueError):
            return Response(
                {"error": "Buyer user not found"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 2. Start Transaction with Pessimistic Lock
        try:
            with transaction.atomic():
                # Lock the listing row to prevent race conditions
                try:
                    listing = Listing.objects.select_for_update().get(pk=listing_id)
                except (Listing.DoesNotExist, ValueError):
                    return self._save_and_respond_error(
                        idempotency_key, 
                        {"error": "Listing not found"}, 
                        status.HTTP_404_NOT_FOUND
                    )

                # Check if listing is already sold
                if listing.status == ListingStatus.SOLD.value:
                    return self._save_and_respond_error(
                        idempotency_key,
                        {"error": "Listing is not in a reservable state (already sold)"},
                        status.HTTP_422_UNPROCESSABLE_ENTITY
                    )

                now = timezone.now()

                # Check if listing is currently reserved
                if listing.status == ListingStatus.RESERVED.value:
                    # Find the active reservation
                    active_res = Reservation.objects.filter(listing=listing, status=ReservationStatus.ACTIVE.value).first()
                    
                    if active_res:
                        # Check if it has expired
                        if now > active_res.expires_at:
                            # Reservation has expired! Mark it as expired
                            active_res.status = ReservationStatus.EXPIRED.value
                            active_res.save()
                            
                            # Transition unit back to listed before reserving again
                            unit = listing.unit
                            unit.release()
                            unit.save()
                            # We can now create a new reservation for the current request
                        else:
                            # Active and NOT expired. Check if it belongs to the same buyer
                            if str(active_res.buyer_id) == str(buyer_id):
                                # Re-returning active reservation details
                                response_body = {
                                    "id": str(active_res.id),
                                    "listing_id": str(active_res.listing_id),
                                    "buyer_id": str(active_res.buyer_id),
                                    "status": active_res.status,
                                    "expires_at": active_res.expires_at.isoformat(),
                                    "message": "You already hold an active reservation for this listing"
                                }
                                return self._save_and_respond(idempotency_key, response_body, status.HTTP_200_OK)
                            else:
                                # Reserved by someone else
                                return self._save_and_respond_error(
                                    idempotency_key,
                                    {"error": "Listing is already reserved by another buyer"},
                                    status.HTTP_409_CONFLICT
                                )
                    # If listing status is reserved but no active reservation exists (corrupted state check)
                    # proceed to create a new reservation

                # Create new reservation
                expires_at = now + timedelta(minutes=30)
                reservation = Reservation.objects.create(
                    listing=listing,
                    buyer=buyer,
                    idempotency_key=idempotency_key,
                    expires_at=expires_at,
                    status=ReservationStatus.ACTIVE.value
                )

                # Update listing status
                listing.status = ListingStatus.RESERVED.value
                listing.save()

                # Also update corresponding unit status to reserved using FSM transition
                unit = listing.unit
                unit.reserve()
                unit.save()

                response_body = {
                    "id": str(reservation.id),
                    "listing_id": str(reservation.listing_id),
                    "buyer_id": str(reservation.buyer_id),
                    "status": reservation.status,
                    "expires_at": reservation.expires_at.isoformat()
                }
                
                return self._save_and_respond(idempotency_key, response_body, status.HTTP_201_CREATED)

        except IntegrityError as ie:
            # Handle late-race condition on duplicate idempotency key (if two threads entered at exact same time)
            # Retrieve the committed key response
            existing_record = IdempotencyRecord.objects.filter(key=idempotency_key).first()
            if existing_record:
                return Response(
                    existing_record.response_body,
                    status=existing_record.response_status,
                    headers={"X-Cache-Lookup": "HIT-INTEGRITY"}
                )
            return Response(
                {"error": "Database integrity conflict occurred during reservation processing"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def _save_and_respond(self, key, body, status_code):
        """Saves idempotency record and returns response."""
        IdempotencyRecord.objects.create(
            key=key,
            response_status=status_code,
            response_body=body
        )
        return Response(body, status=status_code)

    def _save_and_respond_error(self, key, error_body, status_code):
        """We save error responses for idempotency records if requested by spec, or skip if transient.
        Generally, client errors (400, 404, 409, 422) should be idempotent."""
        IdempotencyRecord.objects.create(
            key=key,
            response_status=status_code,
            response_body=error_body
        )
        return Response(error_body, status=status_code)
