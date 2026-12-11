const base = "http://localhost:3000";

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function req(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, headers: response.headers };
}

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name} | ${detail}`);
}

const date = tomorrow();

const home = await fetch(base + "/");
record("Home page loads", home.status === 200, `status ${home.status}`);

const missingName = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "", phone: "9876543210", email: "a@example.com", date, startTime: "19:00", guests: 2 }),
});
record("Missing customer name rejected", missingName.status === 400, `${missingName.status} ${missingName.data.error}`);

const badPhone = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Test Guest", phone: "123", email: "a@example.com", date, startTime: "19:00", guests: 2 }),
});
record("Invalid phone rejected", badPhone.status === 400, `${badPhone.status} ${badPhone.data.error}`);

const zeroGuests = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Test Guest", phone: "9876543210", email: "a@example.com", date, startTime: "19:00", guests: 0 }),
});
record("Zero guests rejected", zeroGuests.status === 400, `${zeroGuests.status} ${zeroGuests.data.error}`);

const past = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Test Guest", phone: "9876543210", email: "a@example.com", date: "2020-01-01", startTime: "19:00", guests: 2 }),
});
record("Past date rejected", past.status === 400, `${past.status} ${past.data.error}`);

const two = await req(`/api/v1/tables/available?date=${date}&time=19:00&guests=2`);
record(
  "Two guests get a 2-seat table if available",
  two.status === 200 && two.data.recommended?.capacity === 2,
  `recommended ${two.data.recommended?.number} capacity ${two.data.recommended?.capacity}`,
);

const three = await req(`/api/v1/tables/available?date=${date}&time=19:00&guests=3`);
record(
  "Three guests get a 4-seat table",
  three.status === 200 && three.data.recommended?.capacity === 4,
  `recommended ${three.data.recommended?.number} capacity ${three.data.recommended?.capacity}`,
);

const eight = await req(`/api/v1/tables/available?date=${date}&time=18:00&guests=8`);
record(
  "Eight guests get a table with enough capacity",
  eight.status === 200 && eight.data.recommended?.capacity >= 8,
  `recommended ${eight.data.recommended?.number} capacity ${eight.data.recommended?.capacity}`,
);

const tooMany = await req(`/api/v1/tables/available?date=${date}&time=19:00&guests=20`);
record(
  "No suitable table returns a clear message",
  tooMany.status === 200 && !tooMany.data.recommended && Boolean(tooMany.data.message),
  tooMany.data.message || JSON.stringify(tooMany.data),
);

const created = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Guest",
    phone: "9876509001",
    email: "qa@example.com",
    date,
    startTime: "19:00",
    guests: 3,
  }),
});
record(
  "Successful reservation",
  created.status === 201 && created.data.reservation?.table?.capacity === 4,
  `${created.status} ${created.data.reservation?.code} table ${created.data.reservation?.table?.number} cap ${created.data.reservation?.table?.capacity} ${created.data.error || ""}`,
);

const overlap = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "Second Guest",
    phone: "9876509002",
    email: "second@example.com",
    date,
    startTime: "19:30",
    guests: 3,
    tableId: created.data.reservation?.tableId,
  }),
});
record(
  "Overlapping same table rejected",
  overlap.status === 409,
  `${overlap.status} ${overlap.data.error || overlap.data.reservation?.code}`,
);

const overCapacity = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "Big Party",
    phone: "9876509003",
    email: "big@example.com",
    date,
    startTime: "18:00",
    guests: 6,
    tableId: created.data.reservation?.tableId,
  }),
});
record(
  "Guests above table capacity rejected",
  overCapacity.status === 400,
  `${overCapacity.status} ${overCapacity.data.error}`,
);

const future = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "Future Guest",
    phone: "9876509004",
    email: "future@example.com",
    date,
    startTime: "20:30",
    guests: 2,
  }),
});
record("Future time slot reservation", future.status === 201, `${future.status} ${future.data.reservation?.code} ${future.data.error || ""}`);

let modified = { status: 0, data: {} };
if (created.data.reservation?.id) {
  modified = await req(`/api/v1/reservations/${created.data.reservation.id}`, {
    method: "PATCH",
    body: JSON.stringify({ startTime: "17:00", guests: 3 }),
  });
}
record("Reservation modification", modified.status === 200, `${modified.status} ${modified.data.reservation?.startTime || modified.data.error}`);

let cancelled = { status: 0, data: {} };
if (future.data.reservation?.id) {
  cancelled = await req(`/api/v1/reservations/${future.data.reservation.id}/cancel`, { method: "POST" });
}
record("Reservation cancellation", cancelled.status === 200 && cancelled.data.reservation?.status === "CANCELLED", `${cancelled.status} ${cancelled.data.reservation?.status}`);

const login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const cookie = login.headers.get("set-cookie") || "";
record("Staff login", login.status === 200, `${login.status} ${login.data.user?.role || login.data.error}`);

const auth = { headers: { cookie: cookie.split(";")[0] } };

const tables = await req("/api/v1/tables");
const cleaning = tables.data.tables?.find((t) => t.status === "CLEANING");
const occupied = tables.data.tables?.find((t) => t.status === "OCCUPIED");

if (cleaning) {
  const walkCleaning = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "Clean Test", phone: "9876509010", guests: cleaning.capacity, tableId: cleaning.id }),
  });
  record("Cleaning table cannot be assigned to walk-in", walkCleaning.status === 409, `${walkCleaning.status} ${walkCleaning.data.error}`);
}

if (occupied) {
  const walkOccupied = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "Occ Test", phone: "9876509011", guests: Math.min(occupied.capacity, 2), tableId: occupied.id }),
  });
  record("Occupied table cannot be assigned to walk-in", walkOccupied.status === 409, `${walkOccupied.status} ${walkOccupied.data.error}`);
}

const walk = await req("/api/v1/walk-ins", {
  method: "POST",
  ...auth,
  body: JSON.stringify({ name: "Walk In Guest", phone: "9876509012", guests: 2 }),
});
record("Walk-in seating", walk.status === 201, `${walk.status} table ${walk.data.reservation?.table?.number} ${walk.data.error || ""}`);

const waitAdd = await req("/api/v1/waiting-list", {
  method: "POST",
  ...auth,
  body: JSON.stringify({ name: "Queue One", phone: "9876509020", guests: 2 }),
});
record("Add waiting list customer", waitAdd.status === 201, `${waitAdd.status} ${waitAdd.data.error || ""}`);

const waitAdd2 = await req("/api/v1/waiting-list", {
  method: "POST",
  ...auth,
  body: JSON.stringify({ name: "Queue Two", phone: "9876509021", guests: 4 }),
});
record("Add multiple waiting customers", waitAdd2.status === 201, `${waitAdd2.status}`);

const queue = await req("/api/v1/waiting-list");
const positions = (queue.data.queue || []).map((item) => item.position);
record(
  "Queue positions assigned",
  queue.status === 200 && positions.length >= 2 && positions[0] === 1,
  `positions ${positions.join(",")}`,
);

const firstWaiting = queue.data.queue?.[0];
if (firstWaiting) {
  const seated = await req(`/api/v1/waiting-list/${firstWaiting.id}/seat`, { method: "POST", ...auth, body: JSON.stringify({}) });
  record("Seat next waiting customer", seated.status === 200 || seated.status === 409, `${seated.status} ${seated.data.error || seated.data.reservation?.table?.number || ""}`);
}

const afterSeat = await req("/api/v1/waiting-list");
const removable = afterSeat.data.queue?.[afterSeat.data.queue.length - 1];
if (removable) {
  const removed = await req(`/api/v1/waiting-list/${removable.id}`, { method: "DELETE", ...auth });
  record("Remove waiting customer", removed.status === 200, `${removed.status}`);
}
const afterRemove = await req("/api/v1/waiting-list");
record("Waiting list updates after changes", afterRemove.status === 200, `count ${afterRemove.data.queue?.length}`);

const dash = await req("/api/v1/dashboard");
const stats = dash.data.stats || {};
record("Dashboard total tables", dash.status === 200 && stats.totalTables === tables.data.tables.length, `total ${stats.totalTables}`);
record("Dashboard available count", typeof stats.available === "number", `available ${stats.available}`);
record("Dashboard occupied count", typeof stats.occupied === "number", `occupied ${stats.occupied}`);
record("Dashboard reservation count", typeof stats.todayReservations === "number", `today ${stats.todayReservations}`);
record("Dashboard occupancy percentage", typeof stats.occupancy === "number", `occupancy ${stats.occupancy}`);

const lookup = await req(`/api/v1/reservations/lookup?code=${created.data.reservation?.code}&phone=9876509001`);
record("Reservation persists and can be looked up", lookup.status === 200, `${lookup.status} ${lookup.data.reservation?.code}`);

const failed = results.filter((item) => !item.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exitCode = 1;
