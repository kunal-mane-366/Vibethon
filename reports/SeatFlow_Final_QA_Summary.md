# SeatFlow Final QA Summary

SeatFlow was tested as a guest reservation and staff seating system. Customers do not need an account, login, password, or OTP.

## Execution summary

- Total test cases: 132
- Executed: 126
- Passed: 126
- Failed: 0
- Blocked: 0
- Not Executed: 6
- Total bugs: 14
- Critical bugs: 0
- High bugs: 2
- Medium bugs: 7
- Low bugs: 5
- Fixed bugs: 14
- Open bugs: 0

## Acceptance checks

- Guest reservation works without customer login.
- Reservations are stored in PostgreSQL.
- Unique booking IDs are generated.
- Smart seating prefers the smallest suitable table.
- Overlapping bookings for the same table are rejected.
- Staff can manage reservations, walk-ins, tables, and the waiting list.
- Dashboard counts matched live table records during testing.
- The existing theme was preserved and polished.

## Remaining known issues

- Database outage, API outage, network failure, empty database, double-click submission, and server restart were not executed.
- Completing a visit sets the table to Cleaning. Staff must release it before it can be seated again.
- Demo staff credentials are shown on the staff login page so judges can sign in.
- The application is not claimed to be bug-free.

## How to run

```bash
npm run dev
```

Open http://localhost:3000
