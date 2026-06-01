import uuid
import threading
from django.test import TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from datetime import timedelta
from rest_framework import status
from rest_framework.test import APIClient
from reservations.models import Store, Users, Unit, Listing, Reservation, IdempotencyRecord
from reservations.enums import ListingStatus, ReservationStatus

class ReservationIntegrationTests(TransactionTestCase):
    """
    Integration tests for the ReGear Listings Reservation Endpoint.
    Inherits from TransactionTestCase to allow multiple concurrent threads
    to access and modify the same physical PostgreSQL database.
    """

    def setUp(self):
        self.client = APIClient()
        
        # Create test store
        self.store = Store.objects.create(
            name="Test Seattle Store", 
            latitude=47.6062, 
            longitude=-122.3321
        )
        
        # Create test users
        self.buyer1 = Users.objects.create(email="buyer1@test.com", role="buyer", name="Buyer One")
        self.buyer2 = Users.objects.create(email="buyer2@test.com", role="buyer", name="Buyer Two")
        
        # Create units
        self.unit_active = Unit.objects.create(
            store=self.store, 
            serial_number="SN-ACT-111", 
            category="cameras", 
            status="listed"
        )
        self.unit_sold = Unit.objects.create(
            store=self.store, 
            serial_number="SN-SLD-222", 
            category="cameras", 
            status="sold"
        )
        
        # Create listings
        self.listing_active = Listing.objects.create(
            unit=self.unit_active, 
            price_cents=100000, 
            title="Active Camera", 
            status=ListingStatus.ACTIVE.value
        )
        self.listing_sold = Listing.objects.create(
            unit=self.unit_sold, 
            price_cents=200000, 
            title="Sold Camera", 
            status=ListingStatus.SOLD.value
        )

    def test_reserve_listing_happy_path(self):
        """Tests standard successful booking path."""
        url = reverse('reserve-listing', kwargs={'listing_id': self.listing_active.id})
        idempotency_key = str(uuid.uuid4())
        
        data = {
            "buyer_id": str(self.buyer1.id),
            "idempotency_key": idempotency_key
        }
        
        response = self.client.post(url, data, format='json')
        
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['listing_id'], str(self.listing_active.id))
        self.assertEqual(response.data['buyer_id'], str(self.buyer1.id))
        self.assertEqual(response.data['status'], ReservationStatus.ACTIVE.value)
        
        # Verify db states
        self.listing_active.refresh_from_db()
        self.assertEqual(self.listing_active.status, ListingStatus.RESERVED.value)
        
        unit = self.listing_active.unit
        unit.refresh_from_db()
        self.assertEqual(unit.status, 'reserved')
        
        # Check that reservation exists in database
        reservation = Reservation.objects.get(idempotency_key=idempotency_key)
        self.assertEqual(reservation.status, ReservationStatus.ACTIVE.value)

    def test_reserve_listing_not_found(self):
        """Tests 404 response for invalid listing UUID."""
        url = reverse('reserve-listing', kwargs={'listing_id': uuid.uuid4()})
        data = {
            "buyer_id": str(self.buyer1.id),
            "idempotency_key": str(uuid.uuid4())
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_reserve_listing_not_reservable_sold(self):
        """Tests 422 response for listings that are already sold."""
        url = reverse('reserve-listing', kwargs={'listing_id': self.listing_sold.id})
        data = {
            "buyer_id": str(self.buyer1.id),
            "idempotency_key": str(uuid.uuid4())
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_422_UNPROCESSABLE_ENTITY)
        self.assertIn("already sold", response.data['error'])

    def test_reserve_idempotency_key_replay(self):
        """Tests that duplicate requests with the same idempotency key return the cached response."""
        url = reverse('reserve-listing', kwargs={'listing_id': self.listing_active.id})
        idempotency_key = str(uuid.uuid4())
        
        data = {
            "buyer_id": str(self.buyer1.id),
            "idempotency_key": idempotency_key
        }
        
        # First request (creates reservation)
        response1 = self.client.post(url, data, format='json')
        self.assertEqual(response1.status_code, status.HTTP_201_CREATED)
        res_id1 = response1.data['id']
        
        # Second request (replays response)
        response2 = self.client.post(url, data, format='json')
        self.assertEqual(response2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response2.headers.get("X-Cache-Lookup"), "HIT")
        self.assertEqual(response2.data['id'], res_id1)
        
        # Verify only one reservation is created in DB
        self.assertEqual(Reservation.objects.filter(idempotency_key=idempotency_key).count(), 1)

    def test_reserve_overwrites_expired_reservation(self):
        """Tests that a new reservation can overwrite a previous expired one."""
        # 1. Create an expired reservation manually for buyer1
        expired_time = timezone.now() - timedelta(minutes=5)
        Reservation.objects.create(
            listing=self.listing_active,
            buyer=self.buyer1,
            status=ReservationStatus.ACTIVE.value,
            expires_at=expired_time,
            idempotency_key="expired-key-123"
        )
        self.listing_active.status = ListingStatus.RESERVED.value
        self.listing_active.save()
        
        self.unit_active.status = 'reserved'
        self.unit_active.save()
        
        # 2. Buyer2 attempts to book the active listing
        url = reverse('reserve-listing', kwargs={'listing_id': self.listing_active.id})
        idempotency_key = str(uuid.uuid4())
        data = {
            "buyer_id": str(self.buyer2.id),
            "idempotency_key": idempotency_key
        }
        
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['buyer_id'], str(self.buyer2.id))
        
        # Verify original reservation was marked expired
        old_res = Reservation.objects.get(idempotency_key="expired-key-123")
        self.assertEqual(old_res.status, ReservationStatus.EXPIRED.value)

    def test_reserve_listing_concurrency_race_condition(self):
        """
        Simulates a concurrency race condition by launching 4 parallel threads
        hitting the reserve endpoint for the same listing at the exact same millisecond.
        Verifies that exactly one thread succeeds (201) and all others fail with 409 Conflict.
        """
        url = reverse('reserve-listing', kwargs={'listing_id': self.listing_active.id})
        
        # Prepare thread sync barrier
        num_threads = 4
        barrier = threading.Barrier(num_threads)
        
        results = []
        threads = []
        
        # Lock to collect response values safely
        results_lock = threading.Lock()

        # Thread execution body
        def make_request(buyer, thread_id):
            client = APIClient()
            idempotency_key = f"concurrency-key-{thread_id}"
            data = {
                "buyer_id": str(buyer.id),
                "idempotency_key": idempotency_key
            }
            
            # Wait for all threads to align
            barrier.wait()
            
            # Fire request concurrently
            try:
                response = client.post(url, data, format='json')
                with results_lock:
                    results.append(response.status_code)
            except Exception as e:
                with results_lock:
                    results.append(str(e))

        # We will dynamically create users to avoid unique constraint violations on same buyers
        buyers = [
            Users.objects.create(email=f"con_buyer_{i}@test.com", role="buyer", name=f"Concurrency Buyer {i}")
            for i in range(num_threads)
        ]

        # Start threads
        for i in range(num_threads):
            t = threading.Thread(target=make_request, args=(buyers[i], i))
            threads.append(t)
            t.start()

        # Join threads
        for t in threads:
            t.join()

        # Analyze concurrency results
        successes = [code for code in results if code == status.HTTP_201_CREATED]
        conflicts = [code for code in results if code == status.HTTP_409_CONFLICT]

        self.assertEqual(len(successes), 1, f"Expected exactly 1 success (201 Created), got {len(successes)}. Results: {results}")
        self.assertEqual(len(conflicts), num_threads - 1, f"Expected {num_threads - 1} conflict(s) (409 Conflict), got {len(conflicts)}")
        
        # Verify database is in correct state
        self.listing_active.refresh_from_db()
        self.assertEqual(self.listing_active.status, ListingStatus.RESERVED.value)
        self.assertEqual(Reservation.objects.filter(listing=self.listing_active, status=ReservationStatus.ACTIVE.value).count(), 1)
