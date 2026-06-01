# ReGear Technical Lead Project

Welcome to the ReGear Tech Lead take-home project repository. This project implements a pre-owned goods marketplace system designed to scale from 30,000 to 200,000 units/month, focusing on database concurrency, transaction safety, and a highly responsive React frontend.

## Project Structure

This repository is structured as follows:

*   **[`/design.md`](file:///c:/amanpreet/testpythonapp/regear/design.md)**: The System Design Document. Covers high-level service architecture, data mutability, API surface definitions, scaling analysis, and architectural ADRs.
*   **[`/schema.sql`](file:///c:/amanpreet/testpythonapp/regear/schema.sql)**: PostgreSQL Schema definitions, core tables (Unit, Listing, Reservation), index optimizations, zero-downtime migration strategy, and specific performance queries.
*   **[`/backend/`](file:///c:/amanpreet/testpythonapp/regear/backend/)**: Django-based backend application. Implements the `/api/v1/listings/` and `/api/v1/listings/{id}/reserve` endpoints with pessimistic concurrency control and request idempotency.
*   **[`/frontend/`](file:///c:/amanpreet/testpythonapp/regear/frontend/)**: React + TypeScript + Vite frontend. Features a paginated listings dashboard, search filters, optimistic UI reservation booking (with transaction rollback), and a 30-minute reservation countdown timer.

---

## Local Setup & Quick Start

Refer to the individual READMEs in each sub-directory for detailed instructions.

### 1. Database Setup
Ensure you have a local PostgreSQL instance running. 
Create a database named `regear`:
```sql
CREATE DATABASE regear;
```

### 2. Backend Setup (Django)
1. Navigate to `/backend/`.
2. Copy `.env.example` to `.env` and fill in your PostgreSQL credentials:
   ```bash
   cp .env.example .env
   ```
3. Set up a Python virtual environment and install packages:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   pip install -r requirements.txt
   ```
4. Run migrations and seed sample listing data:
   ```bash
   python manage.py migrate
   python manage.py loaddata seed_data.json
   ```
5. Run the server:
   ```bash
   python manage.py runserver
   ```

### 3. Frontend Setup (React + Vite)
1. Navigate to `/frontend/`.
2. Install npm packages:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open your browser to `http://localhost:5173`.
