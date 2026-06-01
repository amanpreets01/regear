# ReGear Frontend - React + TypeScript Dashboard

This directory contains the React + TypeScript frontend dashboard for the ReGear platform, scaffolded with Vite. It consumes the Django listings API and implements optimistic UI reservation locks with automatic timer countdowns and rollback recovery.

## Tech Stack
- **Build Tool**: Vite
- **Language**: TypeScript
- **Styling**: Vanilla CSS (Premium Dark Theme with Glassmorphic layouts)
- **Icons**: Lucide React
- **Testing**: Vitest + React Testing Library + JSDOM

---

## Design System & Aesthetics
- **Theme**: Premium Deep Space Dark theme using custom HSL colors.
- **Glassmorphism**: Backdrop blur cards with thin, semi-transparent borders.
- **Visual Feedback**: Pulse indicators for active states, warning animation glows for expiring holdings, and clear badge states.
- **Responsiveness**: Responsive grid and table views down to mobile viewports.
- **Micro-Animations**: Scale hover transitions on buttons, sliding toast alerts, and fade-in container blocks.

---

## Component Decomposition

### 1. Custom Hooks
- **`useListings`**: Handles listings search queries, pagination offsets, and automatic SQLite/Postgres connection detection. If the backend Django API is offline, it activates **Sandbox Mode** automatically, seeding local memory with items so the app remains fully interactive.
- **`useReserveListing`**: Manages the API reservation lifecycle. Performs the optimistic state change instantly, and executes rollback procedures if the server responds with a 409, 422, or 500 error.

### 2. Components
- **`FilterBar`**: Custom category selection dropdowns, status state updates, price ranges, and filters.
- **`ListingTable`**: Renders headers, lists rows, and controls pagination. Displays skeletal loading animations while requests are in flight.
- **`ListingRow`**: Individual row display utilizing Lucide icons, localized currency formatting, and state-dependent buttons.
- **`CountdownTimer`**: 30-minute ticking clock handling client-side holding expiration.
- **`Notification`**: Floating slide-in toast notifications with auto-fade dismissals.

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Server
```bash
npm run dev
```
The application will launch at `http://localhost:5173`.

### 3. Simulator Controls
When you launch the dashboard:
- At the top, you will see a status badge: **"Postgres API Live"** (if Django is running) or **"Sandbox Demonstration Mode"** (if offline).
- You can copy/paste any Buyer UUID to simulate different buyers.
- In **Sandbox Mode**, we have set up specific rows to trigger errors to demonstrate optimistic rollbacks:
  1. Click **Reserve** on *Dewalt Drill*: Fails with a simulated `500 Server Error` and rolls back.
  2. Click **Reserve** on *Yamaha Piano*: Fails with a simulated `409 Conflict` (already reserved by someone else) and rolls back.
  3. Click **Reserve** on *Makita Circular Saw*: Fails with a simulated `422 State Conflict` and rolls back.
  4. Clicking other rows completes successfully, spawning a ticking countdown holding timer.

---

## Running Tests

Run the frontend test suite verifying optimistic UI updates, rollbacks, and idempotency key handling:
```bash
npm run test
```
The test suite utilizes React Testing Library and JSDOM to mock actions, check DOM state updates, and verify logic.
