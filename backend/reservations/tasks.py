from celery import shared_task
from django.db import transaction
from django.utils import timezone
import logging

from .models import Reservation
from .enums import ReservationStatus, ListingStatus

logger = logging.getLogger(__name__)

@shared_task
def sweep_expired_reservations():
    """
    Background Celery task that periodically scans the database for active
    reservations that have exceeded their 30-minute window and releases them.
    """
    now = timezone.now()
    expired_reservations = Reservation.objects.filter(
        status=ReservationStatus.ACTIVE.value,
        expires_at__lt=now
    ).select_related('listing', 'listing__unit')

    count = 0
    for res in expired_reservations:
        try:
            with transaction.atomic():
                # Acquire database row lock on the reservation
                locked_res = Reservation.objects.select_for_update().get(pk=res.pk)
                # Re-verify condition after acquiring lock
                if locked_res.status == ReservationStatus.ACTIVE.value and locked_res.expires_at < now:
                    locked_res.status = ReservationStatus.EXPIRED.value
                    locked_res.save()

                    listing = locked_res.listing
                    listing.status = ListingStatus.ACTIVE.value
                    listing.save()

                    unit = listing.unit
                    unit.release()
                    unit.save()
                    
                    count += 1
                    logger.info(f"Released expired reservation {locked_res.id} for listing {listing.id}")
        except Exception as e:
            logger.error(f"Error sweeping expired reservation {res.id}: {str(e)}")
            
    return f"Successfully swept {count} expired reservations"
