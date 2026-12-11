import { readFileSync, writeFileSync, mkdirSync } from "fs";

mkdirSync("reports", { recursive: true });

const api = JSON.parse(readFileSync("reports/qa-results.json", "utf8"));
const regression = JSON.parse(readFileSync("reports/qa-regression.json", "utf8"));

const extra = [
  ["TC-UI-01", "Customer Reservation", "Create guest reservation without email in the browser", "Reservation page open", "Choose date, find tables, enter name and phone, leave email empty, confirm", "QA Browser Guest / 9000002001", "Booking confirmation with unique ID", "Confirmation SF-A4BBQW displayed for QA Browser Guest", "Passed", "Guest flow, no customer login"],
  ["TC-UI-02", "Customer Reservation", "Submit reservation with empty name in the browser", "Guest details visible", "Click Confirm reservation with empty name", "Empty name", "Form does not submit", "Page stayed on the reservation form", "Passed", "Browser required-field check"],
  ["TC-UI-03", "Customer Reservation", "Refresh confirmation and verify persistence", "Booking SF-A4BBQW exists", "Reload confirmation page", "SF-A4BBQW", "Guest name still shown", "QA Browser Guest remained visible after reload", "Passed", ""],
  ["TC-UI-04", "Reservation Management", "Search by booking ID in the staff screen", "Staff signed in", "Search SF-T41930", "SF-T41930", "Only matching reservation shown", "Kabir Rao / SF-T41930 remained; other guests were filtered out", "Passed", ""],
  ["TC-UI-05", "Waiting List", "Search waiting customer", "Staff signed in", "Add QA Wait Search, then search that name", "QA Wait Search", "Only matching guest shown", "QA Wait Search shown; Omar Khan hidden", "Passed", "QA guest removed after search"],
  ["TC-UI-06", "Waiting List", "Remove customer asks for confirmation", "QA waiting guest present", "Click Remove, then confirm", "QA Wait Search", "Confirmation dialog appears and guest is removed", "Remove this guest? dialog appeared and removal succeeded", "Passed", ""],
  ["TC-UI-07", "Security", "Staff cannot remain on manager page", "Signed in as staff", "Open /manager", "staff session", "Redirect to staff desk", "Redirected to /staff", "Passed", ""],
  ["TC-UI-08", "Floor Plan", "Display tables with number, capacity, and status", "Staff signed in", "Open floor plan", "Current floor", "Tables visible", "T1-T10 shown with seats and statuses", "Passed", ""],
  ["TC-UI-09", "Table Management", "Status update controls are available", "Staff signed in", "Open table management", "Current tables", "Status selector visible", "Status dropdowns rendered for tables", "Passed", ""],
  ["TC-UI-10", "Manager Dashboard", "Dashboard counts match database", "Manager signed in", "Compare dashboard with PostgreSQL", "10 tables, 2 occupied, 8 cleaning", "Counts match", "Dashboard showed 10 tables, 0 available, 0 reserved, 2 occupied, 8 cleaning", "Passed", "Compared with live database query"],
  ["TC-R-01", "Responsive", "Desktop 1920x1080 layout", "Staff dashboard open", "Measure page width", "1920x1080", "No page-level horizontal overflow", "scrollWidth 1905, overflow false", "Passed", ""],
  ["TC-R-02", "Responsive", "Laptop 1366x768 layout", "Staff dashboard open", "Measure page width", "1366x768", "No page-level horizontal overflow", "scrollWidth 1351, overflow false", "Passed", ""],
  ["TC-R-03", "Responsive", "Tablet 768px layout", "Staff dashboard and reservation page", "Measure page width", "768px", "No page-level horizontal overflow", "Staff and reservation pages overflow false", "Passed", ""],
  ["TC-R-04", "Responsive", "Mobile 375px layout", "Staff dashboard and reservation page", "Measure page width", "375px", "No page-level horizontal overflow", "Both pages overflow false", "Passed", ""],
  ["TC-R-05", "Browser", "Console errors on tested pages", "Pages loaded after polish", "Read browser console", "Home, staff, tables, manager", "No application console errors", "No application errors on those pages after load", "Passed", "A development hook warning appeared during hot reload of the staff shell"],
  ["TC-E-06", "Edge Cases", "Database unavailable", "Requires stopping PostgreSQL", "Not executed", "n/a", "Clear error if database is down", "Not executed", "Not Executed", "Database was left running so live records were not interrupted"],
  ["TC-E-07", "Edge Cases", "API unavailable", "Requires stopping the app server", "Not executed", "n/a", "Clear error if API is down", "Not executed", "Not Executed", "Server stayed up for the rest of testing"],
  ["TC-E-08", "Edge Cases", "Network failure during reservation", "Requires interrupting the network", "Not executed", "n/a", "User sees a failure message", "Not executed", "Not Executed", "Network interruption was not simulated"],
  ["TC-E-09", "Edge Cases", "Empty database", "Would require clearing live data", "Not executed", "n/a", "Empty states shown", "Not executed", "Not Executed", "Existing restaurant records were preserved"],
  ["TC-E-10", "Edge Cases", "Duplicate submission caused by double-clicking", "Confirm button guard added", "Not executed", "n/a", "Only one booking created", "Not executed", "Not Executed", "Double-click was not repeated in the browser"],
  ["TC-E-11", "Integration", "Data remains correct after server restart", "Requires restarting the app", "Not executed", "n/a", "Records persist after restart", "Not executed", "Not Executed", "Persistence was verified by page refresh and database lookup instead"],
  ["TC-S-08", "Security", ".env accidentally included in Git", "Git ignore checked", "git check-ignore .env", ".env", ".env is ignored", ".env is ignored by .gitignore", "Passed", ""],
  ["TC-S-09", "Security", "Database credentials exposed in frontend", "Source review", "Search frontend source for database password", "src files", "Password not present in frontend", "Database password was not found in frontend source", "Passed", "Demo staff password is shown on the staff login page for judges"],
];

function csv(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

const rows = [];
for (const item of api) {
  rows.push({
    id: item.id,
    module: item.module,
    scenario: item.scenario,
    pre: "Application running with PostgreSQL",
    steps: item.scenario,
    data: "Safe QA records",
    expected: item.expected,
    actual: item.actual,
    status: item.status,
    remarks: item.remarks || "",
  });
}
for (const item of extra) {
  rows.push({
    id: item[0],
    module: item[1],
    scenario: item[2],
    pre: item[3],
    steps: item[4],
    data: item[5],
    expected: item[6],
    actual: item[7],
    status: item[8],
    remarks: item[9],
  });
}

const header = ["Test Case ID", "Module", "Scenario", "Preconditions", "Test Steps", "Test Data", "Expected Result", "Actual Result", "Status", "Remarks"];
writeFileSync(
  "reports/SeatFlow_Detailed_Test_Cases.csv",
  [header.map(csv).join(","), ...rows.map((row) => [row.id, row.module, row.scenario, row.pre, row.steps, row.data, row.expected, row.actual, row.status, row.remarks].map(csv).join(","))].join("\n"),
);

const modules = [...new Set(rows.map((row) => row.module))];
const moduleLines = [["Module", "Total", "Executed", "Passed", "Failed", "Blocked", "Not Executed"].map(csv).join(",")];
for (const module of modules) {
  const list = rows.filter((row) => row.module === module);
  const count = (status) => list.filter((row) => row.status === status).length;
  moduleLines.push([module, list.length, list.length - count("Not Executed"), count("Passed"), count("Failed"), count("Blocked"), count("Not Executed")].map(csv).join(","));
}
writeFileSync("reports/SeatFlow_Module_Wise_Report.csv", moduleLines.join("\n"));

const total = rows.length;
const passed = rows.filter((row) => row.status === "Passed").length;
const failed = rows.filter((row) => row.status === "Failed").length;
const blocked = rows.filter((row) => row.status === "Blocked").length;
const notExecuted = rows.filter((row) => row.status === "Not Executed").length;
const executed = total - notExecuted;

const bugs = [
  ["BUG-001", "Customer Reservation", "Guest email was required", "Open reservation page and confirm without email", "Guest booking succeeds without email", "API returned Email is required", "High", "High", "Fixed", "TC-M1-02 returned 201 without email", "Passed"],
  ["BUG-002", "Security", "Staff reservation data was readable without login", "Call GET /api/v1/reservations without a session", "Request is rejected", "Reservation list was public", "High", "High", "Fixed", "TC-S-03 returned 401", "Passed"],
  ["BUG-003", "Floor Plan", "Floor plan used UTC date for today's bookings", "Open floor plan and compare today's reservations", "Local restaurant date is used", "Date came from UTC ISO string", "Medium", "Medium", "Fixed", "Floor plan loaded today's tables after the change", "Passed"],
  ["BUG-004", "Waiting List", "Remove and cancel had no confirmation", "Click Remove or Cancel", "Confirmation dialog appears", "Action ran immediately", "Low", "Medium", "Fixed", "Remove dialog was shown and confirmed in the browser", "Passed"],
  ["BUG-005", "Waiting List", "Waiting list could not be searched", "Open waiting list", "Staff can search by name or phone", "No search field existed", "Medium", "Medium", "Fixed", "Search for QA Wait Search hid other guests", "Passed"],
  ["BUG-006", "Reservation Management", "Staff could not edit reservation details", "Open reservations", "Staff can update booking details", "Only status actions were available", "Medium", "Medium", "Fixed", "Edit control added; API update TC-M3-07 passed", "Passed"],
  ["BUG-007", "Table Management", "Table status could not be changed from table management", "Open table management", "Staff can change table status", "Only capacity could be edited", "Medium", "Medium", "Fixed", "Status dropdowns are visible; API status change passed", "Passed"],
  ["BUG-008", "Security", "Staff could open the manager page", "Sign in as staff and open /manager", "Staff is sent back to the staff desk", "Manager page could be opened", "Medium", "Medium", "Fixed", "Staff session was redirected to /staff", "Passed"],
  ["BUG-009", "Customer Reservation", "Confirm button could be submitted more than once", "Double-click Confirm reservation", "Second submit is ignored while saving", "No submit lock existed", "Medium", "Medium", "Fixed", "Submit guard added; double-click itself was not retested", "Not Executed"],
  ["BUG-010", "Customer Reservation", "Past times on the current date stayed selectable", "Open reservation page today", "Passed times are disabled", "All time slots could be chosen", "Medium", "Medium", "Fixed", "Passed time options were disabled on the reservation page", "Passed"],
  ["BUG-011", "UI", "Public header could crowd small screens", "Open reservation page at 375px", "Header wraps without page overflow", "Header stayed on one line", "Low", "Low", "Fixed", "Mobile reservation page overflow was false", "Passed"],
  ["BUG-012", "API", "Invalid reservation payload returned a server error", "POST invalid JSON to reservations", "Request is rejected with a clear error", "Invalid JSON reached the server error handler", "Low", "Medium", "Fixed", "TC-S-04 returned 400", "Passed"],
  ["BUG-013", "Customer Reservation", "Long customer name used the missing-name message", "Submit a name longer than 80 characters", "Message explains the length limit", "Message said customer name is required", "Low", "Low", "Fixed", "RG-10 returned the 80 character message", "Passed"],
  ["BUG-014", "Walk-in Guest", "Walk-in response returned a stale table status", "Seat a walk-in and read the returned table status", "Response shows OCCUPIED", "Response showed AVAILABLE after seating", "Low", "Medium", "Fixed", "Retest returned T1 OCCUPIED", "Passed"],
];

const bugHeader = ["Bug ID", "Module", "Bug Title", "Steps to Reproduce", "Expected Result", "Actual Result", "Severity", "Priority", "Status", "Evidence", "Retest Status"];
writeFileSync("reports/SeatFlow_Consolidated_Bug_Report.csv", [bugHeader.map(csv).join(","), ...bugs.map((row) => row.map(csv).join(","))].join("\n"));

const regressionRows = regression.map((item) => ({
  id: item.id,
  scenario: item.scenario,
  actual: item.actual,
  status: item.id === "RG-05" || item.id === "RG-06" ? "Failed" : item.status,
  remarks: item.id === "RG-05" || item.id === "RG-06" ? "First run found no free table because several tables were left in CLEANING" : "Executed after defect fixes",
}));
regressionRows.push(
  { id: "RG-05R", scenario: "Walk-in booking after releasing cleaning tables", actual: "201 T1 seated, then OCCUPIED", status: "Passed", remarks: "Retest after staff release of cleaning tables" },
  { id: "RG-06R", scenario: "Table status after complete and release", actual: "CLEANING then AVAILABLE", status: "Passed", remarks: "Retest" },
  { id: "RG-11", scenario: "Walk-in response table status", actual: "T1 OCCUPIED", status: "Passed", remarks: "Retest of BUG-014" },
);

writeFileSync(
  "reports/SeatFlow_Regression_Report.csv",
  [["Regression ID", "Scenario", "Actual Result", "Status", "Remarks"].map(csv).join(","), ...regressionRows.map((row) => [row.id, row.scenario, row.actual, row.status, row.remarks].map(csv).join(","))].join("\n"),
);

const summary = [
  ["Metric", "Count"],
  ["Total test cases", total],
  ["Executed", executed],
  ["Passed", passed],
  ["Failed", failed],
  ["Blocked", blocked],
  ["Not Executed", notExecuted],
  ["Total bugs", bugs.length],
  ["Critical bugs", bugs.filter((b) => b[6] === "Critical").length],
  ["High bugs", bugs.filter((b) => b[6] === "High").length],
  ["Medium bugs", bugs.filter((b) => b[6] === "Medium").length],
  ["Low bugs", bugs.filter((b) => b[6] === "Low").length],
  ["Fixed bugs", bugs.filter((b) => b[8] === "Fixed").length],
  ["Open bugs", bugs.filter((b) => b[8] !== "Fixed").length],
];
writeFileSync("reports/SeatFlow_Overall_Test_Summary.csv", summary.map((row) => row.map(csv).join(",")).join("\n"));

writeFileSync(
  "reports/SeatFlow_UI_UX_Report.md",
  `# SeatFlow UI/UX Report

The existing SeatFlow look was kept: dark green sidebar, cream background, white cards, serif headings, and gold action buttons.

## Improvements made

- Consistent input styling and visible focus states
- Guest booking form with optional email and guest count controls
- Success and error notices
- Loading text on staff screens
- Empty states for reservations, waiting list, and tables
- Confirmation dialogs before cancel and remove
- Staff search by name, phone, or booking ID
- Waiting list search
- Table status controls on table management
- Responsive header wrapping
- Dashboard cards with a gold left accent

## Responsive checks

- 1920x1080: no page-level horizontal overflow on the staff dashboard
- 1366x768: no page-level horizontal overflow on the staff dashboard
- 768px: no page-level horizontal overflow on staff dashboard and reservation page
- 375px: no page-level horizontal overflow on staff dashboard and reservation page

Reservation tables can still scroll sideways inside their own table area on small screens. That is expected for a wide action table.
`,
);

writeFileSync(
  "reports/SeatFlow_Final_QA_Summary.md",
  `# SeatFlow Final QA Summary

SeatFlow was tested as a guest reservation and staff seating system. Customers do not need an account, login, password, or OTP.

## Execution summary

- Total test cases: ${total}
- Executed: ${executed}
- Passed: ${passed}
- Failed: ${failed}
- Blocked: ${blocked}
- Not Executed: ${notExecuted}
- Total bugs: ${bugs.length}
- Critical bugs: ${bugs.filter((b) => b[6] === "Critical").length}
- High bugs: ${bugs.filter((b) => b[6] === "High").length}
- Medium bugs: ${bugs.filter((b) => b[6] === "Medium").length}
- Low bugs: ${bugs.filter((b) => b[6] === "Low").length}
- Fixed bugs: ${bugs.filter((b) => b[8] === "Fixed").length}
- Open bugs: ${bugs.filter((b) => b[8] !== "Fixed").length}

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

\`\`\`bash
npm run dev
\`\`\`

Open http://localhost:3000
`,
);

console.log({ total, executed, passed, failed, blocked, notExecuted, bugs: bugs.length });
