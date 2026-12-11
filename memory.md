# SeatFlow memory

## Project
- SeatFlow: restaurant reservation + smart seating
- Stack: Next.js App Router, Prisma 6, PostgreSQL, Tailwind, Lucide, Recharts
- DB: localhost:5432, database Vibethon
- Never drop existing database or data
- Migrations live in prisma/migrations
- APIs under /api/v1/*
- Do not git commit/push unless asked

## Patterns
- Prisma models mapped to snake_case tables
- Reservation times stored as date string YYYY-MM-DD and time HH:MM
- Active statuses: PENDING, CONFIRMED, CHECKED_IN, SEATED
- Table assignment uses a transaction, row lock, and overlap recheck
- Session cookie seatflow_session, scrypt password hashes
- Demo users: staff@seatflow.demo / staff123, manager@seatflow.demo / manager123

## Commands
- npm run setup
- npm run dev
- http://localhost:3000

## Guest access
- Customers book as guests. No customer login, signup, password, or OTP.
- Email and special requests are optional. Name and phone are required.
- Staff search reservations by name, phone, or booking ID.

## Notes
- Eight-guest recommendation uses T6 when that table has no overlapping booking
- Seed includes T1-T10 sample floor
- .env is gitignored; .env.example has placeholder password
- Dashboard keeps KPIs, today’s reservations, occupancy, upcoming (max 5), recent activity (max 6), and waiting summary
- Full history lives at /staff/history with database pagination, search, filters, and page size 10 or 15
- Test records are identified by QA names, Browser Guest, 900000 phones, and payload-like text. Records are not deleted. Demo history hides them by default; staff can open Test records or All records
- Customer names and requests are rendered as text, never as HTML
- Homepage reservation card overlaps the hero; the card needs relative z-10 so hero stacking does not cover the field labels
- Date and current-time values are applied after mount so server HTML matches the first client render
