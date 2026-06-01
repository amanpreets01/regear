# ReGear System Design Document

This document outlines the architecture, data models, and scaling strategy to transition ReGear from processing **30,000 units/month** to **200,000 units/month** (approx. 7x growth) within the next 18 months.

---

## High-Level Architecture

The system is designed as a **Modular Monolith** initially, with logical boundaries prepared to transition into microservices (Catalog Service, Operations Service, and Checkout/Reservation Service) when scaling limits are reached.

```mermaid
graph TD
    User([Customer Web/Mobile]) -->|HTTPS| CDN[CloudFront CDN]
    OpsUser([Intake/Ops Agents]) -->|HTTPS| CDN
    CDN -->|Dynamic Requests| ALB[Application Load Balancer]
    
    subgraph AppServer [Application Cluster - ECS / Fargate]
        Monolith[Django Monolith API]
    end
    ALB --> Monolith
    
    %% Cache & Storage Layer
    Monolith -->|Read/Write Session & Locks| Redis[(Redis Cluster)]
    Monolith -->|Primary Writes| PG_Primary[(PostgreSQL Primary DB)]
    Monolith -->|Read-Heavy Queries| PG_Replica[(PostgreSQL Read Replicas)]
    
    %% Async Processing
    Monolith -->|Publish Events| SQS[AWS SQS / EventBridge]
    SQS --> Worker[Celery Worker Cluster]
    Worker -->|Async Tasks e.g. Expiry Sweep| PG_Primary
    Worker -->|Sync Index| OpenSearch[(OpenSearch Cluster)]
    
    %% Search
    Monolith -->|Read Searches| OpenSearch
    
    %% Media Assets
    Monolith -->|Store Images| S3[AWS S3 Bucket]
```

### Component Breakdown
1. **CDN (CloudFront)**: Serves static assets for the React frontend, caches catalog listings and detail page responses at the edge.
2. **Application Load Balancer (ALB)**: Routes incoming requests to stateless containers.
3. **Django Application Cluster**: Runs the core API logic. In-store ops tools and customer APIs run on separate container pools to prevent heavy search queries from impacting internal ops.
4. **PostgreSQL Primary/Replica**: 
   - **Primary**: Handles all writes, updates, and transaction-sensitive operations (intake, inspection, listing, reservation checkout).
   - **Replicas**: Serves read-heavy pages like catalog lists, history, and store views.
5. **Redis Cluster**: Handles session storage, rate limiting, and serves as a cache for popular search results and listings.
6. **Celery Worker & SQS**: Manages asynchronous tasks (e.g., automatically releasing expired reservations, generating inspection PDFs, sending confirmation emails, and syncing catalog updates to OpenSearch).
7. **OpenSearch**: Powering full-text search, keyword indexing, and complex category filters once Postgres text search begins to hit CPU limits.

---

## Core Data Model

Each inventory unit is a unique physical asset (`Quantity = 1`), making inventory tracking highly transactional. 

```mermaid
erDiagram
    STORE ||--o{ Users : "employs"
    STORE ||--o{ UNIT : "receives"
    Users ||--o{ INSPECTION : "performs"
    UNIT ||--|| INSPECTION : "inspected_by"
    UNIT ||--o| LISTING : "becomes"
    LISTING ||--o| RESERVATION : "holds"
    RESERVATION }|--|| Users : "reserved_by"
    ORDER ||--|| LISTING : "purchases"
    ORDER }|--|| Users : "placed_by"

    STORE {
        uuid id PK
        string name
        decimal latitude
        decimal longitude
        timestamp created_at
    }

    Users {
        uuid id PK
        string email
        string role "buyer | agent | inspector | manager"
        string name
        timestamp created_at
    }

    UNIT {
        uuid id PK
        uuid store_id FK
        string serial_number
        string category "cameras | instruments | tools"
        string status "procured | inspected | refurbished | priced | listed | reserved | sold | returned"
        string condition_grade "nullable"
        timestamp created_at
        timestamp updated_at
    }

    INSPECTION {
        uuid id PK
        uuid unit_id FK
        uuid inspector_id FK
        boolean passed
        text notes
        timestamp created_at
    }

    LISTING {
        uuid id PK
        uuid unit_id FK "unique"
        integer price_cents
        string title
        text description
        string status "active | reserved | sold"
        timestamp created_at
        timestamp updated_at
    }

    RESERVATION {
        uuid id PK
        uuid listing_id FK "unique"
        uuid buyer_id FK
        string status "active | completed | expired"
        string idempotency_key "unique"
        timestamp expires_at
        timestamp created_at
    }

    ORDER {
        uuid id PK
        uuid listing_id FK "unique"
        uuid buyer_id FK
        integer total_amount_cents
        string status "paid | refunded | shipped"
        timestamp created_at
    }
```

### Mutability Analysis

| Table | Field | Mutability | Rationale |
| :--- | :--- | :--- | :--- |
| **Unit** | `status` | **Mutable** | Updates as the unit moves along the operational pipeline (e.g. `procured` -> `inspected`). |
| **Unit** | `condition_grade` | **Mutable** | Assigned during inspection, and can be updated upon refurbishment. |
| **Unit** | `serial_number` | **Immutable** | Represents the physical object's identity; changing it risks audit trail corruption. |
| **Listing** | `price_cents` | **Mutable** | Price can be updated for discounts or market changes before purchase. |
| **Listing** | `status` | **Mutable** | Changes to `reserved` during checkout or `sold` upon successful payment. |
| **Reservation**| `status` | **Mutable** | Transitions from `active` to `completed` (purchased) or `expired` (swept by worker). |
| **Reservation**| `expires_at` | **Mutable** | Can be extended under customer checkout interactions (e.g. adding 10 mins). |
| **Reservation**| `idempotency_key` | **Immutable** | Uniquely identifies a specific reservation request; must never change. |
| **Order** | `total_amount_cents`| **Immutable** | Financial records of transactions must remain static once created. |

---

## API Surface (Core Endpoints)

| Method | Path | Target Role | Concurrency / Consistency Controls | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **POST** | `/api/v1/units` | Intake Agent | Idempotency key checked on intake serial number to prevent duplicate double-scans. | Procures a new second-hand item at a store. |
| **POST** | `/api/v1/inspections` | Inspector | Transactions wrap unit state updates to prevent inspection updates on sold/deleted items. | Submits unit inspection notes and outcomes. |
| **POST** | `/api/v1/listings` | Manager | Verifies unit state is `refurbished` before publishing. | Prices and publishes a unit to the catalog. |
| **GET** | `/api/v1/listings` | Customer | Read replica routing. Cursor pagination (highly stable for infinite scroll). | Paginated list of active listings with filters. |
| **GET** | `/api/v1/listings/{id}` | Customer | Cached in Redis (10s TTL) to absorb peak traffic. | Detailed listing page. |
| **POST** | `/api/v1/listings/{id}/reserve`| Customer | **Pessimistic Row Lock** on `Listing` + Unique Constraints + Idempotency replay checking. | Reserves a unit for 30 minutes. |
| **POST** | `/api/v1/listings/{id}/release`| Customer/Sys | Pessimistic locking. Reverts status to `active` / `available`. | Cancels reservation, releasing lock for others. |
| **POST** | `/api/v1/orders` | Customer | Atomic transaction: processes payment and transitions reservation to `completed`. | Completes purchase, updating listing to `sold`. |

---

## Scaling Plan (30,000 to 200,000 Units/Month)

### 1. Scaling Math (at 200k Units/Month)
*   **Intake/Inspection Volume**: 200k units/month ≈ 6.6k units/day. Peak ops: ~300 units/hour. Very low operational write load (less than 1 QPS).
*   **Search/Catalog Volume**: Assuming a 50:1 browsing-to-booking ratio, 200k sales/month means 10,000,000 listings search page loads/month.
    *   **Average Search QPS**: 10,000,000 / (30 days * 86,400s) ≈ **4 QPS**.
    *   **Peak Search QPS**: Assuming a 10x peak traffic spike (e.g. evening hours or sales), peak load is **40 QPS**.
*   **Detail Page Views**: Assuming 5 details views per search, peak is **200 QPS**.
*   **Reservation (Writes)**: Peak reservation requests (due to hot items/bots): **50 - 100 QPS**.
*   **Storage Growth**: 200,000 units/month translates to:
    *   `units` table: 2.4 million rows/year. (At ~500 bytes/row = 1.2 GB/year).
    *   `reservations` table: ~3 million entries/year (including expired). (At ~300 bytes/row = 900 MB/year).
    *   Overall database size increases by ~3-4 GB/year. This is well within standard PostgreSQL capacity, but index sizes will grow and must fit in memory (RAM).

### 2. Primary Bottlenecks & Solutions
1.  **Hot Item Reservation Contention**: Multiple users attempting to reserve a single high-value unit (e.g., a vintage Leica camera) simultaneously will create heavy database lock queues.
    *   *Solution*: Set a brief, non-blocking lock timeout using `SELECT FOR UPDATE NOWAIT` or `SKIP LOCKED`. If the lock is held, fail instantly with a `409 Conflict` (meaning someone else got it) rather than stacking connection pools.
2.  **Listing Table CPU Exhaustion**: Marketplace users running rich category, store, and price queries against millions of historically sold items.
    *   *Solution*: Database Partitioning. Partition the `listings` table by status (e.g., partition `listings_active` vs `listings_historical`). 99% of customer traffic targets active items, reducing active query scans to <50k rows.
3.  **Connection Pool Exhaustion**: Long-running search queries blocking database connections, preventing reservation checkout transactions.
    *   *Solution*: Separate connections pools. Configure Django read replicas for `GET /listings` search queries and keep the primary database cluster dedicated solely to writing operations (intakes, inspections, reservations).

---

## Architectural Trade-offs

### 1. Modular Monolith vs. Microservices Now
*   **Context**: ReGear needs to scale fast, and developers are familiar with microservice benefits.
*   **Decision**: Keep a **Modular Monolith** (using Django apps for logical boundaries: `intake`, `catalog`, `checkout`), and deploy them on separate container pools.
*   **Rationale**: Microservices add distributed transaction headaches, network overhead, and CI/CD complexity. By separating DB schemas logically and deploying identical code to dedicated autoscaling ECS pools (e.g. `ops-api`, `customer-api`), we get 90% of microservice scaling benefits with 10% of the operational overhead.

### 2. Monolith Search (PostgreSQL) vs. Separate Search Index (OpenSearch)
*   **Context**: Customers need to search and filter listings by category, price, and location.
*   **Decision**: Start with PostgreSQL using GIN indexes on structured fields and transition to OpenSearch as search load exceeds 100 QPS.
*   **Rationale**: Keeping search inside PostgreSQL avoids the "dual-write" problem (where database changes fail to sync to OpenSearch, resulting in ghost listings). With proper composite indexes, Postgres can easily handle 200k active items at 50 QPS. We defer OpenSearch to minimize operations overhead on Day 1.

### 3. Concurrency Lock: Database Pessimistic Row Lock vs. Redis Distributed Lock
*   **Context**: Ensuring a unique physical unit cannot be reserved by two buyers simultaneously.
*   **Decision**: Choose **Pessimistic Row Lock (`SELECT FOR UPDATE` in PG)** inside a database transaction.
*   **Rationale**: Redis locks require managing expiration, fallback logic, and complex sync blocks outside the database transaction. Since PostgreSQL is our single source of truth and natively guarantees ACID consistency, locking the listing row directly during the reservation write ensures absolute concurrency safety with zero chance of out-of-sync dual-booking.

---

## What to Defer (First 6 Months)

1.  **Real-Time Push Notifications**: Defer WebSockets/SSE for listing reservation updates. Standard frontend polling (every 10 seconds) or local timers are sufficient for displaying countdowns without inflating socket server costs.
2.  **Payment Gateway Integration (Mocked)**: Keep payment workflows simulated via internal state transitions.
3.  **Automated Price Markdown Engine**: Defer automated pricing rules. Operations managers will manually input unit prices upon completing refurbishment.
4.  **Warehouse Logistics System**: Avoid complex location shelf-tracking in the database. Unit locations will simply be tied to the `store_id` state.
