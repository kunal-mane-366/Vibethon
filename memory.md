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
- Waiting list queue tokens are unique. Customer status pages use an unguessable access token at /queue/[token]
- Queue order is priority descending, then arrival time ascending. Existing waiting rows without tokens are backfilled
- Queue notifications are unique per entry, event, and channel. SMS and WhatsApp are skipped when credentials or consent are missing
- Queue links become inactive after seating or removal. QR codes are generated locally as SVG
- Existing database columns use Prisma field names, including accessToken, notifySms, and linkActive
- Guest queue join is public at POST /api/v1/queue and does not require customer login
- Queue column-name migration is applied. Database schema is up to date. Dev server remains on http://localhost:3000
- Table turnover starts when a reservation becomes SEATED. Default dining duration is stored in app_settings as diningDurationMinutes, default 50
- Countdown remaining time is expectedReleaseAt minus server time. Refresh does not restart seatedAt or expectedReleaseAt
- table_turnovers stores reservationId, tableId, seatedAt, expectedReleaseAt, actualReleasedAt, diningDurationMinutes, and version
- Countdown reaching zero does not free a table. Marking an occupied table CLEANING completes seated reservations, records actualReleasedAt, and leaves the table in CLEANING
- Marking AVAILABLE while seated guests remain is rejected. Concurrent timer edits use version and return 409. Concurrent table status updates use updatedAt and fromStatus
- Manager Table Turnover Monitor is on /manager. Floor plan shows the live remaining estimate on occupied tables
- Turnover migration 20261211184500_table_turnover is applied. Existing reservation rows were kept
- Dev server restarted after Prisma generate and is serving http://localhost:3000
