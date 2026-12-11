# SeatFlow features

## Customer

- Restaurant information
- Date, time, and guest count
- Available tables for that slot
- Recommended table, capacity, reason, and alternatives
- Name, phone, email, and special requests
- Confirmation code
- Lookup, modify, and cancel

## Staff

- Today’s reservations
- Walk-in seating
- Search and filter
- Check-in, seat, complete, cancel, no-show
- Assign or change a table
- Waiting list add, seat, and remove
- Floor plan status changes
- Mark cleaning and release a table

## Manager

- Table counts by status
- Today’s reservations and occupancy
- Waiting list count
- Reservation history
- Table capacity management

## Smart seating

The recommendation uses live table and reservation records.

1. Keep tables that can seat the party.
2. Prefer the smallest suitable capacity.
3. Skip tables with overlapping active reservations.
4. Skip occupied or cleaning tables for immediate seating.
5. Recheck availability inside a database transaction before saving.
6. Reject a second booking for the same table and overlapping time.

Default reservation duration is 90 minutes.
