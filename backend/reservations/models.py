import uuid
from django.db import models
from django.utils import timezone
from django_fsm import FSMField, transition
from .enums import UserRole, UnitStatus, ListingStatus, ReservationStatus, OrderStatus

class TimeStampModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Users(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=15, choices=[(r.value, r.value) for r in UserRole])
    name = models.CharField(max_length=255)

    class Meta:
        db_table = 'users'

    def __str__(self):
        return f"{self.name} ({self.role})"


class Store(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    class Meta:
        db_table = 'stores'

    def __str__(self):
        return self.name


class Unit(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name='units')
    serial_number = models.CharField(max_length=100, unique=True)
    category = models.CharField(max_length=100)
    status = FSMField(
        default=UnitStatus.PROCURED.value,
        choices=[(s.value, s.value) for s in UnitStatus]
    )
    condition_grade = models.CharField(max_length=20, null=True, blank=True)

    class Meta:
        db_table = 'units'

    # FSM Transitions
    @transition(field=status, source=UnitStatus.PROCURED.value, target=UnitStatus.INSPECTED.value)
    def inspect(self):
        """Transition procured unit to inspected state."""
        pass

    @transition(field=status, source=UnitStatus.INSPECTED.value, target=UnitStatus.REFURBISHED.value)
    def refurbish(self):
        """Transition inspected unit to refurbished state."""
        pass

    @transition(field=status, source=UnitStatus.REFURBISHED.value, target=UnitStatus.PRICED.value)
    def price(self):
        """Transition refurbished unit to priced state."""
        pass

    @transition(field=status, source=UnitStatus.PRICED.value, target=UnitStatus.LISTED.value)
    def list_unit(self):
        """Transition priced unit to listed state."""
        pass

    @transition(field=status, source=UnitStatus.LISTED.value, target=UnitStatus.RESERVED.value)
    def reserve(self):
        """Transition listed unit to reserved state."""
        pass

    @transition(field=status, source=UnitStatus.RESERVED.value, target=UnitStatus.SOLD.value)
    def sell(self):
        """Transition reserved unit to sold state."""
        pass

    @transition(field=status, source=UnitStatus.RESERVED.value, target=UnitStatus.LISTED.value)
    def release(self):
        """Transition reserved unit back to listed state."""
        pass

    @transition(field=status, source='*', target=UnitStatus.RETURNED.value)
    def return_unit(self):
        """Transition any unit to returned state."""
        pass

    def __str__(self):
        return f"{self.serial_number} - {self.category} ({self.status})"


class Listing(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    unit = models.OneToOneField(Unit, on_delete=models.RESTRICT, related_name='listing')
    price_cents = models.IntegerField()
    title = models.CharField(max_length=255)
    description = models.TextField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=[(s.value, s.value) for s in ListingStatus],
        default=ListingStatus.ACTIVE.value
    )

    class Meta:
        db_table = 'listings'

    def __str__(self):
        return f"{self.title} (${self.price_cents / 100:.2f})"


class Reservation(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    listing = models.ForeignKey(Listing, on_delete=models.RESTRICT, related_name='reservations')
    buyer = models.ForeignKey(Users, on_delete=models.PROTECT, related_name='reservations')
    status = models.CharField(
        max_length=20,
        choices=[(s.value, s.value) for s in ReservationStatus],
        default=ReservationStatus.ACTIVE.value
    )
    idempotency_key = models.CharField(max_length=255, unique=True)
    expires_at = models.DateTimeField()

    class Meta:
        db_table = 'reservations'

    @property
    def is_expired(self):
        return self.status == ReservationStatus.ACTIVE.value and timezone.now() > self.expires_at

    def __str__(self):
        return f"Reservation for {self.listing.title} by {self.buyer.name} (Status: {self.status})"


class Order(TimeStampModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    listing = models.OneToOneField(Listing, on_delete=models.RESTRICT, related_name='order')
    buyer = models.ForeignKey(Users, on_delete=models.PROTECT, related_name='orders')
    total_amount_cents = models.IntegerField()
    status = models.CharField(
        max_length=20,
        choices=[(s.value, s.value) for s in OrderStatus],
        default=OrderStatus.PAID.value
    )

    class Meta:
        db_table = 'orders'


class IdempotencyRecord(TimeStampModel):
    key = models.CharField(primary_key=True, max_length=255)
    response_status = models.IntegerField()
    response_body = models.JSONField()

    class Meta:
        db_table = 'idempotency_records'

    def __str__(self):
        return f"{self.key} ({self.response_status})"
