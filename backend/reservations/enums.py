from enum import Enum

class UserRole(str, Enum):
    BUYER = 'buyer'
    AGENT = 'agent'
    INSPECTOR = 'inspector'
    MANAGER = 'manager'

class UnitStatus(str, Enum):
    PROCURED = 'procured'
    INSPECTED = 'inspected'
    REFURBISHED = 'refurbished'
    PRICED = 'priced'
    LISTED = 'listed'
    RESERVED = 'reserved'
    SOLD = 'sold'
    RETURNED = 'returned'

class ListingStatus(str, Enum):
    ACTIVE = 'active'
    RESERVED = 'reserved'
    SOLD = 'sold'

class ReservationStatus(str, Enum):
    ACTIVE = 'active'
    COMPLETED = 'completed'
    EXPIRED = 'expired'

class OrderStatus(str, Enum):
    PAID = 'paid'
    REFUNDED = 'refunded'
    SHIPPED = 'shipped'
