# SeatFlow

Smart Reservations. Smarter Seating.

SeatFlow is a restaurant reservation and seating platform. Customers can book a table, staff can run the floor, and managers can see live capacity.

## Stack

- Next.js (React) with API routes
- PostgreSQL database `Vibethon`
- Prisma migrations
- Tailwind CSS, Lucide icons, Recharts

## Setup

1. Install Node.js dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and set the PostgreSQL password.

3. Create tables and load sample data:

```bash
npm run setup
```

4. Start the application:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo logins

- Receptionist: `staff@seatflow.demo` / `staff123`
- Manager: `manager@seatflow.demo` / `manager123`

## What SeatFlow does

- Guest reservation without customer login. Email is optional. Booking ID is shown after confirmation.
- Smart seating that recommends the smallest available table that fits the party
- Overlap checks so the same table is not given to two bookings at the same time
- Staff desk for today’s bookings, walk-ins, check-in, seating, completion, cancellation, and no-shows
- Floor plan with available, reserved, occupied, and cleaning statuses
- Waiting list with queue position and estimated wait time
- Guest queue join, live queue status page, QR link, and staff notification status
- Table management for numbers and capacities
- Manager dashboard with live counts, occupancy, history, and activity

## Pages

- `/` customer reservation
- `/confirm/[code]` booking confirmation
- `/manage` view, change, or cancel a booking
- `/login` staff and manager sign in
- `/staff` staff desk
- `/staff/reservations` reservation management
- `/staff/floor` floor plan
- `/queue` guest waiting-list join
- `/queue/[token]` live queue status
- `/staff/waiting` waiting list
- `/staff/tables` table management
- `/manager` manager dashboard

## API

All routes use `/api/v1`.

- `GET /api/v1/restaurant`
- `GET /api/v1/tables`
- `GET /api/v1/tables/available`
- `POST /api/v1/tables`
- `PATCH /api/v1/tables/:id`
- `PATCH /api/v1/tables/:id/status`
- `GET|POST /api/v1/reservations`
- `GET /api/v1/reservations/lookup`
- `PATCH /api/v1/reservations/:id`
- `POST /api/v1/reservations/:id/cancel`
- `POST /api/v1/reservations/:id/assign`
- `POST /api/v1/reservations/:id/action`
- `POST /api/v1/walk-ins`
- `GET|POST /api/v1/waiting-list`
- `POST /api/v1/waiting-list/:id/seat`
- `DELETE /api/v1/waiting-list/:id`
- `GET /api/v1/dashboard`

## Features

See `FEATURES.md`.

## Demo plan

See `DEMO.md`.

## Prompts

See `PROMPTS.md`.
