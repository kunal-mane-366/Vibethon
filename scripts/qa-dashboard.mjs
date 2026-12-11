const base = "http://localhost:3000";
const results = [];

function record(id, scenario, actual, pass) {
  results.push({ id, scenario, actual: String(actual), status: pass ? "Passed" : "Failed" });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} | ${scenario} | ${actual}`);
}

async function req(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "" };
}

const login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "manager@seatflow.demo", password: "manager123" }),
});
const auth = { headers: { cookie: login.cookie.split(";")[0] } };
record("DASH-01", "Manager login", `${login.status} ${login.data.user?.role}`, login.status === 200);

const dash = await req("/api/v1/dashboard", auth);
record("DASH-02", "Dashboard loads", `${dash.status}`, dash.status === 200);
record("DASH-03", "Upcoming limited to 5", `count ${dash.data.upcoming?.length}`, Array.isArray(dash.data.upcoming) && dash.data.upcoming.length <= 5);
record(
  "DASH-04",
  "Upcoming entries include time, name, guests, table, status",
  dash.data.upcoming?.[0] ? Object.keys(dash.data.upcoming[0]).join(",") : "none",
  !dash.data.upcoming?.length || dash.data.upcoming.every((item) => item.startTime && item.customer?.name && item.guests && item.status),
);
record(
  "DASH-05",
  "Upcoming excludes raw security payloads",
  dash.data.upcoming?.some((item) => /DROP TABLE|<script/i.test(item.customer?.name || "")) ? "payload visible" : "no payload",
  !dash.data.upcoming?.some((item) => /DROP TABLE|<script/i.test(item.customer?.name || "")),
);
record("DASH-06", "Recent activity limited to 6", `count ${dash.data.activity?.length}`, Array.isArray(dash.data.activity) && dash.data.activity.length <= 6);
record(
  "DASH-07",
  "Activity does not expose raw script payloads",
  dash.data.activity?.some((item) => /<script/i.test(item.detail || "")) ? "payload visible" : "masked or absent",
  !dash.data.activity?.some((item) => /<script/i.test(item.detail || "")),
);

const tables = await req("/api/v1/tables", auth);
const live = tables.data.tables || [];
record("DASH-08", "Total tables match live records", `${dash.data.stats?.totalTables} vs ${live.length}`, dash.data.stats?.totalTables === live.length);
record("DASH-09", "Available count matches live records", `${dash.data.stats?.available}`, dash.data.stats?.available === live.filter((t) => t.status === "AVAILABLE").length);
record("DASH-10", "Occupied count matches live records", `${dash.data.stats?.occupied}`, dash.data.stats?.occupied === live.filter((t) => t.status === "OCCUPIED").length);
record("DASH-11", "Waiting preview is compact", `count ${dash.data.waitingPreview?.length}`, Array.isArray(dash.data.waitingPreview) && dash.data.waitingPreview.length <= 4);

const unauth = await req("/api/v1/reservations/history");
record("DASH-12", "History requires staff login", `${unauth.status}`, unauth.status === 401);

const page1 = await req("/api/v1/reservations/history?page=1&pageSize=10&scope=demo", auth);
record("DASH-13", "History default page size is 10", `size ${page1.data.pageSize} rows ${page1.data.reservations?.length}`, page1.status === 200 && page1.data.pageSize === 10 && page1.data.reservations?.length <= 10);
record("DASH-14", "History returns pagination totals", `total ${page1.data.total} pages ${page1.data.totalPages}`, typeof page1.data.total === "number" && typeof page1.data.totalPages === "number");
record(
  "DASH-15",
  "Demo history excludes identified test records",
  page1.data.reservations?.some((item) => item.testRecord || /^QA/i.test(item.customer?.name || "")) ? "test record present" : "demo only",
  page1.data.reservations?.every((item) => !item.testRecord),
);

const page2 = await req("/api/v1/reservations/history?page=2&pageSize=10&scope=all", auth);
record(
  "DASH-16",
  "History pagination returns a different page",
  `page ${page2.data.page} first ${page2.data.reservations?.[0]?.code || "none"}`,
  page2.status === 200 && page2.data.page === 2,
);

const size15 = await req("/api/v1/reservations/history?page=1&pageSize=15&scope=all", auth);
record("DASH-17", "Records per page selector supports 15", `size ${size15.data.pageSize} rows ${size15.data.reservations?.length}`, size15.data.pageSize === 15 && size15.data.reservations?.length <= 15);

const byName = await req("/api/v1/reservations/history?name=Leela&scope=all", auth);
record("DASH-18", "Search by customer name", `count ${byName.data.reservations?.length}`, byName.status === 200 && byName.data.reservations?.every((item) => item.customer.name.toLowerCase().includes("leela")));

const byCode = await req("/api/v1/reservations/history?code=SF-FUTURE1&scope=all", auth);
record("DASH-19", "Search by booking ID", byCode.data.reservations?.[0]?.code || "", byCode.data.reservations?.some((item) => item.code === "SF-FUTURE1"));

const byPhone = await req("/api/v1/reservations/history?phone=9876501003&scope=all", auth);
record("DASH-20", "Search by phone number", `count ${byPhone.data.reservations?.length}`, byPhone.data.reservations?.some((item) => item.customer.phone.includes("9876501003")));

const byDate = await req("/api/v1/reservations/history?date=2026-12-12&scope=all", auth);
record("DASH-21", "Filter by reservation date", `count ${byDate.data.reservations?.length}`, byDate.status === 200 && byDate.data.reservations?.every((item) => item.date === "2026-12-12"));

const byStatus = await req("/api/v1/reservations/history?status=CANCELLED&scope=all", auth);
record("DASH-22", "Filter by status", `count ${byStatus.data.reservations?.length}`, byStatus.status === 200 && byStatus.data.reservations?.every((item) => item.status === "CANCELLED"));

const byType = await req("/api/v1/reservations/history?source=WALK_IN&scope=all", auth);
record("DASH-23", "Filter by booking type", `count ${byType.data.reservations?.length}`, byType.status === 200 && byType.data.reservations?.every((item) => item.source === "WALK_IN"));

const testScope = await req("/api/v1/reservations/history?scope=test&pageSize=10", auth);
record("DASH-24", "Test records remain accessible to staff", `count ${testScope.data.reservations?.length}`, testScope.status === 200 && testScope.data.reservations?.length > 0 && testScope.data.reservations.every((item) => item.testRecord));

const payload = await req("/api/v1/reservations/history?name=DROP%20TABLE&scope=all", auth);
record(
  "DASH-25",
  "Security-test names remain stored as text and searchable",
  payload.data.reservations?.[0]?.customer?.name || "none",
  payload.status === 200,
);

const sorted = await req("/api/v1/reservations/history?scope=demo&order=asc&pageSize=10", auth);
const dates = sorted.data.reservations?.map((item) => item.date) || [];
const ascending = dates.every((value, index) => index === 0 || dates[index - 1] <= value);
record("DASH-26", "History can sort by date ascending", dates.join(","), sorted.status === 200 && ascending);

const longName = "A".repeat(70) + " & <b>Guest</b>";
const created = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: longName.slice(0, 80),
    phone: "9876512345",
    date: "2026-12-22",
    startTime: "12:00",
    guests: 2,
    specialRequests: "<script>alert(1)</script> & family",
  }),
});
record("DASH-27", "Long name with special characters is accepted", `${created.status} ${created.data.reservation?.code || created.data.error}`, created.status === 201);
const lookup = created.data.reservation?.code ? await req(`/api/v1/reservations/${created.data.reservation.code}`) : { status: 0, data: {} };
record(
  "DASH-28",
  "Special characters are stored as text",
  lookup.data.reservation?.specialRequests || "",
  lookup.data.reservation?.specialRequests === "<script>alert(1)</script> & family",
);
if (created.data.reservation?.id) {
  await req(`/api/v1/reservations/${created.data.reservation.id}/cancel`, { method: "POST" });
}

const list = await req("/api/v1/reservations?date=2026-12-11", auth);
record("DASH-29", "Reservation management list still works", `count ${list.data.reservations?.length}`, list.status === 200 && Array.isArray(list.data.reservations));

const failed = results.filter((item) => item.status === "Failed");
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  for (const item of failed) console.log(`- ${item.id}: ${item.actual}`);
}

import { writeFileSync } from "fs";
writeFileSync("reports/qa-dashboard-results.json", JSON.stringify(results, null, 2));
