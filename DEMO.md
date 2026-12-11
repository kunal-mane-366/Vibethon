# SeatFlow demo plan (2–3 minutes)

SeatFlow helps restaurants take bookings, seat guests on the right table, and keep staff aware of the floor.

## Scenario 1 — Customer booking

1. Open http://localhost:3000
2. Choose tomorrow, 7:00 PM, 3 guests.
3. Show the recommended 4-seat table and the alternatives.
4. Enter a name, phone, and email, then confirm.
5. Show the booking code. Refresh the page to show the booking is saved.

## Scenario 2 — Smart seating

1. Search for 2 guests and show a 2-seat table when one is free.
2. Search for 3 guests and show a 4-seat table instead of a larger table.
3. Search for 8 guests and show a table with enough seats.
4. Search for 20 guests and show the “no suitable table” message.

## Scenario 3 — Staff floor

1. Sign in as `staff@seatflow.demo` / `staff123`.
2. Open Floor plan. Point out green available, blue reserved, red occupied, and orange cleaning.
3. Click a table, mark it cleaning, then release it.
4. From Staff desk, seat a walk-in and show the assigned table.

## Scenario 4 — Waiting list

1. Open Waiting list.
2. Add a guest and show queue position plus the estimated wait label.
3. Seat or remove a guest and show the queue update.

## Scenario 5 — Manager view

1. Sign in as `manager@seatflow.demo` / `manager123`.
2. Show total tables, available, reserved, occupied, cleaning, occupancy, and waiting count.
3. Show that the numbers come from live bookings, not fixed sample totals.

## What makes SeatFlow different

It recommends the smallest table that fits, blocks overlapping bookings for the same table, and keeps the floor plan, waiting list, and dashboard tied to the same restaurant records.
