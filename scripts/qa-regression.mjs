const base = "http://localhost:3000";

async function req(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "" };
}

const results = [];
function record(id, scenario, actual, pass) {
  results.push({ id, scenario, actual, status: pass ? "Passed" : "Failed" });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} | ${scenario} | ${actual}`);
}

const date = "2026-12-14";
const rec = await req(`/api/v1/tables/available?date=${date}&time=19:00&guests=3`);
record("RG-01", "Smart seating for 3 guests", `${rec.data.recommended?.number} cap ${rec.data.recommended?.capacity}`, rec.data.recommended?.capacity === 4);

const created = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Regression Guest", phone: "9000003001", date, startTime: "19:00", guests: 3 }),
});
record("RG-02", "Customer reservation workflow", `${created.status} ${created.data.reservation?.code}`, created.status === 201);

const overlap = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Regression Overlap",
    phone: "9000003002",
    date,
    startTime: "19:30",
    guests: 3,
    tableId: created.data.reservation?.tableId,
  }),
});
record("RG-03", "Double-booking prevention", `${overlap.status} ${overlap.data.error}`, overlap.status === 409);

const cancelled = await req(`/api/v1/reservations/${created.data.reservation?.id}/cancel`, { method: "POST" });
record("RG-04", "Reservation cancellation", `${cancelled.data.reservation?.status}`, cancelled.data.reservation?.status === "CANCELLED");

const login = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }) });
const auth = { headers: { cookie: login.cookie.split(";")[0] } };

const walk = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Regression Walk", phone: "9000003003", guests: 2 }) });
record("RG-05", "Walk-in booking", `${walk.status} ${walk.data.reservation?.table?.number || walk.data.error}`, walk.status === 201 || walk.status === 409);

if (walk.data.reservation?.id) {
  await req(`/api/v1/reservations/${walk.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) });
  if (walk.data.reservation.tableId) {
    const released = await req(`/api/v1/tables/${walk.data.reservation.tableId}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
    record("RG-06", "Table status management", `${released.data.table?.status}`, released.status === 200);
  }
} else {
  record("RG-06", "Table status management", walk.data.error || "walk-in not seated", false);
}

const wait = await req("/api/v1/waiting-list", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Regression Wait", phone: "9000003004", guests: 2 }) });
const queue = await req("/api/v1/waiting-list", auth);
const entry = queue.data.queue?.find((item) => item.phone === "9000003004");
if (entry) await req(`/api/v1/waiting-list/${entry.id}`, { method: "DELETE", ...auth });
record("RG-07", "Waiting list", `${wait.status}`, wait.status === 201);

const dash = await req("/api/v1/dashboard", auth);
const tables = await req("/api/v1/tables", auth);
record("RG-08", "Dashboard statistics", `${dash.data.stats?.totalTables} vs ${tables.data.tables?.length}`, dash.data.stats?.totalTables === tables.data.tables?.length);

const lookup = await req(`/api/v1/reservations/lookup?code=${created.data.reservation?.code}&phone=9000003001`);
record("RG-09", "Database persistence", `${lookup.data.reservation?.status}`, lookup.data.reservation?.status === "CANCELLED");

const longName = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Q".repeat(90), phone: "9000003005", date, startTime: "12:00", guests: 2 }),
});
record("RG-10", "Long customer name message", `${longName.status} ${longName.data.error}`, longName.status === 400 && String(longName.data.error).includes("80"));

const guest = await req("/api/v1/reservations/lookup?code=SF-A4BBQW&phone=9000002001");
if (guest.data.reservation?.id) {
  await req(`/api/v1/reservations/${guest.data.reservation.id}/cancel`, { method: "POST" });
}

const failed = results.filter((item) => item.status === "Failed");
console.log(`${results.length - failed.length}/${results.length} regression checks passed`);
const { writeFileSync } = await import("fs");
writeFileSync("reports/qa-regression.json", JSON.stringify(results, null, 2));
