-- ==========================================
-- ReGear PostgreSQL Core DDL Schema
-- ==========================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Stores Table
CREATE TABLE stores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 2. Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(15) NOT NULL,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 3. Units Table (One unique record per physical item)
CREATE TABLE units (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID NOT NULL REFERENCES stores(id),
    serial_number VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'procured' NOT NULL,
    condition_grade VARCHAR(20),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 4. Inspections Table
CREATE TABLE inspections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    inspector_id UUID NOT NULL REFERENCES users(id),
    passed BOOLEAN NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 5. Listings Table (Items for sale in marketplace)
CREATE TABLE listings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_id UUID UNIQUE NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'active' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 6. Reservations Table (Holds unit for buyer during checkout)
CREATE TABLE reservations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
    buyer_id UUID NOT NULL REFERENCES users(id),
    status VARCHAR(20) DEFAULT 'active' NOT NULL,
    idempotency_key VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 7. Orders Table (Record of sale)
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id UUID UNIQUE NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
    buyer_id UUID NOT NULL REFERENCES users(id),
    total_amount_cents INTEGER NOT NULL CHECK (total_amount_cents >= 0),
    status VARCHAR(20) DEFAULT 'paid' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 8. Idempotency Records (System-wide API idempotency storage)
CREATE TABLE idempotency_records (
    key VARCHAR(255) PRIMARY KEY,
    response_status INTEGER NOT NULL,
    response_body JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ==========================================
-- Day One Indexes
-- ==========================================

-- Index on Unit Status and Updated_at (for ops dashboard sweep queries)
CREATE INDEX idx_units_status_updated_at ON units(status, updated_at);

-- Index on Unit store_id (for listing units by location)
CREATE INDEX idx_units_store_id ON units(store_id);

-- Composite Index for marketplace filter search (GET /listings)
-- Helps filter active items by price, ordered by creation recency
CREATE INDEX idx_listings_search ON listings(status, price_cents, created_at DESC) 
    INCLUDE (title, unit_id); -- Index-only scan capability for listings catalog list

-- Index on active/expired reservations expires_at (for Celery cron worker sweep)
CREATE INDEX idx_reservations_expiry ON reservations(status, expires_at) 
    WHERE (status = 'active'); -- Partial index to keep index size small

-- Index on buyer_id in reservations (to query active reservations for a specific user dashboard)
CREATE INDEX idx_reservations_buyer ON reservations(buyer_id, status);

-- Index on order buyer_id (for listing order history)
CREATE INDEX idx_orders_buyer ON orders(buyer_id);


-- ==========================================
-- Migration Strategy Note (50M-row Units Table)
-- ==========================================
/*
To add a new nullable `condition_grade` column to a 50M-row units table in production without downtime:
1. Add the column to the table as NULLABLE (adding nullable columns is instantaneous in PG as it's a metadata-only change):
   ALTER TABLE units ADD COLUMN condition_grade VARCHAR(20) DEFAULT NULL;
2. Backfill the existing rows in batches in a background job to avoid locking:
   -- e.g., run in Celery / Python script in batches of 10,000 rows with a sleep(0.1) in-between:
   -- UPDATE units SET condition_grade = 'good' WHERE id IN (SELECT id FROM units WHERE condition_grade IS NULL LIMIT 10000);
3. If a DEFAULT/NOT NULL constraint is needed:
   Add a CHECK constraint without validation:
   ALTER TABLE units ADD CONSTRAINT units_condition_grade_not_null CHECK (condition_grade IS NOT NULL) NOT VALID;
   Validate the constraint in the background (does not block writes/reads):
   ALTER TABLE units VALIDATE CONSTRAINT units_condition_grade_not_null;
4. Replace CHECK constraint with standard NOT NULL (instantaneous as PG knows it is already verified):
   ALTER TABLE units ALTER COLUMN condition_grade SET NOT NULL;
   ALTER TABLE units DROP CONSTRAINT units_condition_grade_not_null;
*/


-- ==========================================
-- Core Queries
-- ==========================================

-- Query 1: Marketplace Search
-- "Show available listings for category X, price range Y-Z, sorted by recency, page 3."
-- Assumes page size of 20 (page 3 = OFFSET 40 LIMIT 20)
-- Index used: idx_listings_search (status, category, price_cents, created_at DESC)
-- Rationale: Performs an index-only scan (or fast index scan) on status='active', category='cameras', and price_cents between 10000 and 50000, sorting by created_at DESC.
SELECT l.id, l.title, l.price_cents, u.category, u.store_id, l.created_at
FROM listings l
JOIN units u ON l.unit_id = u.id
WHERE l.status = 'active'
  AND u.category = :category_name
  AND l.price_cents BETWEEN :min_price AND :max_price
ORDER BY l.created_at DESC
LIMIT 20 OFFSET 40;


-- Query 2: Ops Dashboard
-- "Units stuck in the Inspected state for more than 48 hours, grouped by store."
-- Index used: idx_units_status_updated_at (status, updated_at)
-- Rationale: Fast index scan to isolate units with status='inspected' and filters out rows where updated_at is recent, then groups by store.
SELECT u.store_id, s.name AS store_name, COUNT(u.id) AS stuck_unit_count
FROM units u
JOIN stores s ON u.store_id = s.id
WHERE u.status = 'inspected'
  AND u.updated_at < NOW() - INTERVAL '48 hours'
GROUP BY u.store_id, s.name
ORDER BY stuck_unit_count DESC;


-- Query 3: Reservation Expiry Sweep
-- "Find reservations older than 30 minutes that are still active."
-- Index used: idx_reservations_expiry (status, expires_at) WHERE status='active'
-- Rationale: The partial index covers only active reservations. A quick index-scan directly retrieves expired reservations without scan overhead of completed/expired history.
SELECT id, listing_id, buyer_id, expires_at
FROM reservations
WHERE status = 'active'
  AND expires_at < NOW();
