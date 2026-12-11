const base = "http://localhost:3000";
const results = [];
const stamp = Date.now().toString().slice(-6);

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

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(base + "/api/v1/restaurant");
      if (response.ok) return true;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

function rowFor(monitor, reservationId) {
  return (monitor.tables || []).find((item) => item.reservationId === reservationId);
}

const ready = await waitForServer();
record("T-00", "Application responds", ready ? "ready" : "not ready", ready);
if (!ready) process.exit(1);

const staffLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const staff = { headers: { cookie: (staffLogin.cookie || "").split(";")[0] } };
record("T-01", "Staff login", `${staffLogin.status}`, staffLogin.status === 200);

const managerLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "manager@seatflow.demo", password: "manager123" }),
});
const manager = { headers: { cookie: (managerLogin.cookie || "").split(";")[0] } };
record("T-02", "Manager login", `${managerLogin.status}`, managerLogin.status === 200);

const staffTwoLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const staffTwo = { headers: { cookie: (staffTwoLogin.cookie || "").split(";")[0] } };

const unauth = await req("/api/v1/turnover");
record("T-03", "Turnover monitor requires staff login", `${unauth.status}`, unauth.status === 401);

const staffDefault = await req("/api/v1/turnover", {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ defaultDiningMinutes: 50 }),
});
record("T-04", "Staff cannot change default dining duration", `${staffDefault.status}`, staffDefault.status === 403);

const setDefault = await req("/api/v1/turnover", {
  method: "PATCH",
  headers: manager.headers,
  body: JSON.stringify({ defaultDiningMinutes: 50 }),
});
record("T-05", "Manager can configure default dining duration", `${setDefault.status} default ${setDefault.data.defaultDiningMinutes}`, setDefault.status === 200 && setDefault.data.defaultDiningMinutes === 50);

const tablesBefore = await req("/api/v1/tables", manager);
const available = (tablesBefore.data.tables || []).filter((table) => table.status === "AVAILABLE" || table.status === "RESERVED");
record("T-06", "Enough tables available for turnover seating", `available ${available.length}`, available.length >= 3);

async function freeTable(table) {
  if (!table) return;
  await req(`/api/v1/tables/${table.id}/status`, {
    method: "PATCH",
    headers: staff.headers,
    body: JSON.stringify({ status: "CLEANING" }),
  });
  await req(`/api/v1/tables/${table.id}/status`, {
    method: "PATCH",
    headers: staff.headers,
    body: JSON.stringify({ status: "AVAILABLE" }),
  });
}

const tableA = available[0];
const tableB = available[1];
const tableC = available[2];

const walk40 = await req("/api/v1/walk-ins", {
  method: "POST",
  headers: staff.headers,
  body: JSON.stringify({
    name: "QA Turnover Rahul",
    phone: `900000${stamp}1`.slice(0, 15),
    guests: 2,
    tableId: tableA?.id,
    diningDurationMinutes: 40,
  }),
});
record("T-07", "Customer seated starts countdown with 40-minute dining duration", `${walk40.status} ${walk40.data.reservation?.status} ${walk40.data.reservation?.diningDurationMinutes}`, walk40.status === 201 && walk40.data.reservation?.status === "SEATED" && walk40.data.reservation?.diningDurationMinutes === 40 && Boolean(walk40.data.reservation?.seatedAt) && Boolean(walk40.data.reservation?.expectedReleaseAt));

const walk50 = await req("/api/v1/walk-ins", {
  method: "POST",
  headers: staff.headers,
  body: JSON.stringify({
    name: "QA Turnover Priya",
    phone: `900000${stamp}2`.slice(0, 15),
    guests: 2,
    tableId: tableB?.id,
    diningDurationMinutes: 50,
  }),
});
record("T-08", "50-minute dining duration is stored", `${walk50.status} ${walk50.data.reservation?.diningDurationMinutes}`, walk50.status === 201 && walk50.data.reservation?.diningDurationMinutes === 50);

const walk60 = await req("/api/v1/walk-ins", {
  method: "POST",
  headers: staff.headers,
  body: JSON.stringify({
    name: "QA Turnover Amit",
    phone: `900000${stamp}3`.slice(0, 15),
    guests: 3,
    tableId: tableC?.id,
    diningDurationMinutes: 60,
  }),
});
record("T-09", "60-minute dining duration is stored", `${walk60.status} ${walk60.data.reservation?.diningDurationMinutes}`, walk60.status === 201 && walk60.data.reservation?.diningDurationMinutes === 60);

const monitor1 = await req("/api/v1/turnover", manager);
const row40 = rowFor(monitor1.data, walk40.data.reservation?.id);
const row50 = rowFor(monitor1.data, walk50.data.reservation?.id);
const row60 = rowFor(monitor1.data, walk60.data.reservation?.id);
const span40 = row40 ? new Date(row40.expectedReleaseAt).getTime() - new Date(row40.seatedAt).getTime() : 0;
const span50 = row50 ? new Date(row50.expectedReleaseAt).getTime() - new Date(row50.seatedAt).getTime() : 0;
record("T-10", "40-minute countdown remaining is based on server timestamps", `${row40?.remainingMs} span ${span40} tone ${row40?.tone}`, Boolean(row40) && Math.abs(span40 - 40 * 60_000) < 2000 && row40.remainingMs > 38 * 60_000 && row40.tone === "green");
record("T-11", "50-minute countdown remaining is based on server timestamps", `${row50?.remainingMs} span ${span50}`, Boolean(row50) && Math.abs(span50 - 50 * 60_000) < 2000 && row50.remainingMs > 48 * 60_000);
record("T-12", "Multiple occupied tables appear together", `${Boolean(row40)} ${Boolean(row50)} ${Boolean(row60)}`, Boolean(row40 && row50 && row60));
record("T-13", "Monitor includes table, guest, seating time, and status", `${row40?.tableNumber} ${row40?.customerName} ${row40?.guests} ${row40?.tableStatus}`, row40?.tableNumber === tableA?.number && row40?.customerName === "QA Turnover Rahul" && row40?.guests === 2 && row40?.tableStatus === "OCCUPIED" && Boolean(row40?.seatedAt) && Boolean(row40?.expectedReleaseAt));

await new Promise((resolve) => setTimeout(resolve, 2100));
const monitor2 = await req("/api/v1/turnover", manager);
const row40b = rowFor(monitor2.data, walk40.data.reservation?.id);
const sameStart = row40b?.seatedAt === row40?.seatedAt && row40b?.expectedReleaseAt === row40?.expectedReleaseAt;
const decreased = row40 && row40b ? row40.remainingMs - row40b.remainingMs : 0;
record("T-14", "Reload keeps countdown accurate and does not restart it", `same ${sameStart} decreased ${decreased}`, sameStart && decreased >= 1500 && decreased <= 5000 && row40b.remainingMs < 40 * 60_000);

const warn15 = await req(`/api/v1/turnover/${row50.id}`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ expectedReleaseAt: new Date(Date.now() + 10 * 60_000).toISOString(), version: row50.version }),
});
const after15 = rowFor(warn15.data, walk50.data.reservation?.id);
record("T-15", "15-minute warning is shown between 5 and 15 minutes", `${warn15.status} ${after15?.tone} ${after15?.alerts?.join(" | ")}`, warn15.status === 200 && after15?.tone === "yellow" && (after15?.alerts || []).some((item) => item.includes("15 minutes")));

const warn5 = await req(`/api/v1/turnover/${after15.id}`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ expectedReleaseAt: new Date(Date.now() + 3 * 60_000).toISOString(), version: after15.version }),
});
const after5 = rowFor(warn5.data, walk50.data.reservation?.id);
record("T-16", "5-minute warning is shown under 5 minutes", `${warn5.status} ${after5?.tone} ${after5?.alerts?.join(" | ")}`, warn5.status === 200 && after5?.tone === "red" && (after5?.alerts || []).some((item) => item.includes("5 minutes")));

const zero = await req(`/api/v1/turnover/${after5.id}`, {
  method: "PATCH",
  headers: manager.headers,
  body: JSON.stringify({ expectedReleaseAt: new Date(Date.now() - 1000).toISOString(), version: after5.version }),
});
const afterZero = rowFor(zero.data, walk50.data.reservation?.id);
const tablesAfterZero = await req("/api/v1/tables", manager);
const tableBAfter = (tablesAfterZero.data.tables || []).find((table) => table.id === tableB.id);
record("T-17", "Countdown reaching zero does not mark the table available", `${afterZero?.remainingMs} status ${tableBAfter?.status}`, zero.status === 200 && afterZero?.remainingMs <= 0 && tableBAfter?.status === "OCCUPIED");
record("T-18", "Overdue status appears after expected dining time", `${afterZero?.tone} overdue ${afterZero?.overdue} ${afterZero?.alerts?.join(" | ")}`, afterZero?.tone === "overdue" && afterZero?.overdue === true && (afterZero?.alerts || []).some((item) => item.includes("exceeded")));

const beforeExtend = rowFor((await req("/api/v1/turnover", manager)).data, walk40.data.reservation?.id);
const extended = await req(`/api/v1/turnover/${beforeExtend.id}`, {
  method: "PATCH",
  headers: manager.headers,
  body: JSON.stringify({ extendMinutes: 15, version: beforeExtend.version }),
});
const afterExtend = rowFor(extended.data, walk40.data.reservation?.id);
record("T-19", "Manager extends dining duration", `${extended.status} before ${beforeExtend?.remainingMs} after ${afterExtend?.remainingMs}`, extended.status === 200 && afterExtend.remainingMs > beforeExtend.remainingMs + 14 * 60_000);

const changed = await req(`/api/v1/turnover/${afterExtend.id}`, {
  method: "PATCH",
  headers: manager.headers,
  body: JSON.stringify({ expectedReleaseAt: new Date(Date.now() + 25 * 60_000).toISOString(), version: afterExtend.version }),
});
const afterChange = rowFor(changed.data, walk40.data.reservation?.id);
record("T-20", "Manager changes expected release time", `${changed.status} remaining ${afterChange?.remainingMs}`, changed.status === 200 && afterChange.remainingMs > 23 * 60_000 && afterChange.remainingMs < 26 * 60_000);

const staleVersion = beforeExtend.version;
const conflict = await req(`/api/v1/turnover/${afterChange.id}`, {
  method: "PATCH",
  headers: staffTwo.headers,
  body: JSON.stringify({ extendMinutes: 5, version: staleVersion }),
});
record("T-21", "Second staff update with a stale timer version is rejected", `${conflict.status} ${conflict.data.error || ""}`, conflict.status === 409);

const floor = await req("/api/v1/tables", staff);
const floorRow = (floor.data.tables || []).find((table) => table.id === tableA.id);
record("T-27", "Floor plan data includes occupied table countdown", `${floorRow?.status} remaining ${floorRow?.turnover?.remainingMs}`, floorRow?.status === "OCCUPIED" && typeof floorRow?.turnover?.remainingMs === "number");

const otherTable = ((await req("/api/v1/tables", staff)).data.tables || []).find((table) => table.id !== tableA.id && (table.status === "AVAILABLE" || table.status === "RESERVED"));
const occupiedAssignTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Turnover Assign",
    phone: `900000${stamp}4`.slice(0, 15),
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: "18:00",
    guests: 2,
    tableId: otherTable?.id,
  }),
});
const assignOccupied = await req(`/api/v1/reservations/${occupiedAssignTarget.data.reservation?.id}/assign`, {
  method: "POST",
  headers: staff.headers,
  body: JSON.stringify({ tableId: tableA.id }),
});
record("T-23", "Occupied table cannot be assigned to another party", `${assignOccupied.status} ${assignOccupied.data.error || ""}`, assignOccupied.status === 409);

const tablesNow = await req("/api/v1/tables", staff);
const tableANow = (tablesNow.data.tables || []).find((table) => table.id === tableA.id);
const firstStatus = await req(`/api/v1/tables/${tableA.id}/status`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ status: "CLEANING", updatedAt: tableANow.updatedAt, fromStatus: tableANow.status }),
});
const secondStatus = await req(`/api/v1/tables/${tableA.id}/status`, {
  method: "PATCH",
  headers: staffTwo.headers,
  body: JSON.stringify({ status: "AVAILABLE", updatedAt: tableANow.updatedAt, fromStatus: tableANow.status }),
});
record("T-22", "Two staff members updating the same table: stale status is rejected", `first ${firstStatus.status} second ${secondStatus.status} ${secondStatus.data.error || ""}`, firstStatus.status === 200 && secondStatus.status === 409);

const early = await req(`/api/v1/tables/${tableC.id}/status`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ status: "CLEANING" }),
});
const afterEarly = await req("/api/v1/turnover", manager);
const earlyRow = rowFor(afterEarly.data, walk60.data.reservation?.id);
const tablesEarly = await req("/api/v1/tables", staff);
const tableCEarly = (tablesEarly.data.tables || []).find((table) => table.id === tableC.id);
const reservationEarly = await req(`/api/v1/reservations/${walk60.data.reservation?.id}`, staff);
record("T-24", "Early departure marks the table cleaning and stops the timer", `${early.status} table ${tableCEarly?.status} timer ${earlyRow ? "active" : "released"} reservation ${reservationEarly.data.reservation?.status} released ${reservationEarly.data.reservation?.actualReleasedAt || ""}`, early.status === 200 && tableCEarly?.status === "CLEANING" && !earlyRow && reservationEarly.data.reservation?.status === "COMPLETED" && Boolean(reservationEarly.data.reservation?.actualReleasedAt));

const availableBlocked = await req(`/api/v1/tables/${tableB.id}/status`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ status: "AVAILABLE" }),
});
record("T-25", "Occupied table with seated guests cannot be marked available", `${availableBlocked.status} ${availableBlocked.data.error || ""}`, availableBlocked.status === 409);

const cleaned = await req(`/api/v1/tables/${tableC.id}/status`, {
  method: "PATCH",
  headers: staff.headers,
  body: JSON.stringify({ status: "AVAILABLE" }),
});
const tablesCleaned = await req("/api/v1/tables", staff);
const tableCClean = (tablesCleaned.data.tables || []).find((table) => table.id === tableC.id);
record("T-26", "After cleaning, staff can mark the table available", `${cleaned.status} ${tableCClean?.status}`, cleaned.status === 200 && tableCClean?.status === "AVAILABLE");

const unauthStatus = await req(`/api/v1/tables/${tableC.id}/status`, {
  method: "PATCH",
  body: JSON.stringify({ status: "CLEANING" }),
});
record("T-28", "Unauthenticated user cannot mark a table cleaning", `${unauthStatus.status}`, unauthStatus.status === 401);

await freeTable(tableA);
await freeTable(tableB);
if (occupiedAssignTarget.data.reservation?.id) {
  await req(`/api/v1/reservations/${occupiedAssignTarget.data.reservation.id}/cancel`, { method: "POST", headers: staff.headers });
}

const dashboard = await req("/api/v1/dashboard", manager);
record("T-29", "Manager dashboard still loads after turnover actions", `${dashboard.status} occupied ${dashboard.data.stats?.occupied}`, dashboard.status === 200 && typeof dashboard.data.stats?.occupied === "number");

const history = await req("/api/v1/reservations/history?page=1&pageSize=10", staff);
record("T-30", "Reservation history still paginates", `${history.status}`, history.status === 200);

const failed = results.filter((item) => item.status === "Failed").length;
console.log(`RESULT ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
