# ReGear Backend - Django API

This directory contains the Django backend API for the ReGear platform. It implements listing lookups and reservation checkout bookings, optimized for concurrency safety and idempotency.

## Tech Stack
- **Framework**: Django REST Framework (DRF)
- **Database**: PostgreSQL (via `psycopg2-binary`)
- **Testing**: Django `TransactionTestCase`

---

## Setup & Running Locally

Ensure you have a local PostgreSQL database running.

### 1. Database Creation
Connect to your local Postgres instance and create the database:
```sql
CREATE DATABASE regear;
```

### 2. Configure Environment
1. Copy the example `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Update the environment variables in `.env` with your local PostgreSQL credentials:
   - `DB_NAME`: Database name (e.g. `regear`)
   - `DB_USER`: Your local PG user (e.g. `postgres`)
   - `DB_PASSWORD`: Your local PG password
   - `DB_HOST`: Database host (e.g. `localhost`)
   - `DB_PORT`: Database port (e.g. `5432`)

### 3. Install Dependencies
Create a virtual environment and install packages:
```bash
python -m venv venv
# On Windows (PowerShell):
venv\Scripts\Activate.ps1
# On Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
```

### 4. Run Migrations & Seed Data
Generate tables and seed sample stores, users, and listings:
```bash
python manage.py migrate
python manage.py seed_db
```
The `seed_db` command prints out the generated test **Buyer UUID**, which you will need to copy and paste into the frontend application to act as the current logged-in buyer!

### 5. Start Development Server
```bash
python manage.py runserver
```
The server will start running at `http://localhost:8000/`.

---

## Running Tests

Run the test suite using Django's test runner:
```bash
python manage.py test
```
The test suite includes `test_reserve_listing_concurrency_race_condition` which spawns 4 parallel threads executing reservation requests simultaneously to verify database locking correctness.
