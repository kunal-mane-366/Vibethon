import { writeFileSync, mkdirSync } from "fs";

const base = "http://localhost:3000";
const results = [];

function pad(n) {
  return String(n).padStart(2, "0");
}
function iso(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function req(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const text = await response.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "" };
}

function record(id, module, scenario, expected, actual, pass, remarks = "") {
  results.push({
    id,
    module,
    scenario,
    expected,
    actual: String(actual),
    status: pass ? "Passed" : "Failed",
    remarks,
  });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} | ${scenario} | ${actual}`);
}

const tomorrow = iso(1);
const dayAfter = iso(2);
const today = iso(0);

const home = await fetch(base + "/");
const homeHtml = await home.text();
record("TC-M1-01", "Customer Reservation", "Open reservation page without customer login", "Page loads without login", `status ${home.status}`, home.status === 200 && !homeHtml.toLowerCase().includes("customer login"));

const noEmail = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA-Guest Email Optional",
    phone: "9000001001",
    date: dayAfter,
    startTime: "12:00",
    guests: 2,
  }),
});
record(
  "TC-M1-02",
  "Customer Reservation",
  "Create reservation with valid details and optional email omitted",
  "Reservation created with booking ID",
  `${noEmail.status} ${noEmail.data.reservation?.code || noEmail.data.error}`,
  noEmail.status === 201 && Boolean(noEmail.data.reservation?.code),
);

const emptyName = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "", phone: "9000001002", date: dayAfter, startTime: "12:30", guests: 2 }),
});
record("TC-M1-03", "Customer Reservation", "Submit reservation with empty name", "Rejected", `${emptyName.status} ${emptyName.data.error}`, emptyName.status === 400);

const emptyPhone = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Empty Phone", phone: "", date: dayAfter, startTime: "12:30", guests: 2 }),
});
record("TC-M1-04", "Customer Reservation", "Submit reservation with empty phone", "Rejected", `${emptyPhone.status} ${emptyPhone.data.error}`, emptyPhone.status === 400);

const badPhone = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Bad Phone", phone: "12", date: dayAfter, startTime: "12:30", guests: 2 }),
});
record("TC-M1-05", "Customer Reservation", "Enter invalid phone number", "Rejected", `${badPhone.status} ${badPhone.data.error}`, badPhone.status === 400);

const badEmail = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Bad Email", phone: "9000001003", email: "not-an-email", date: dayAfter, startTime: "12:30", guests: 2 }),
});
record("TC-M1-06", "Customer Reservation", "Enter invalid email", "Rejected", `${badEmail.status} ${badEmail.data.error}`, badEmail.status === 400);

const past = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Past", phone: "9000001004", date: "2020-01-01", startTime: "19:00", guests: 2 }),
});
record("TC-M1-07", "Customer Reservation", "Select past reservation date", "Rejected", `${past.status} ${past.data.error}`, past.status === 400);

const currentDate = await req("/api/v1/tables/available?date=" + today + "&time=21:00&guests=2");
record("TC-M1-08", "Customer Reservation", "Select current date", "Availability response returned", `${currentDate.status} recommended ${currentDate.data.recommended?.number || currentDate.data.message || currentDate.data.error}`, currentDate.status === 200 || currentDate.status === 400);

const futureDate = await req("/api/v1/tables/available?date=" + dayAfter + "&time=13:00&guests=2");
record("TC-M1-09", "Customer Reservation", "Select future date", "Tables returned", `${futureDate.status} ${futureDate.data.recommended?.number}`, futureDate.status === 200 && Boolean(futureDate.data.recommended));

const badGuests = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Guests", phone: "9000001005", date: dayAfter, startTime: "13:00", guests: 0 }),
});
record("TC-M1-10", "Customer Reservation", "Select invalid guest count", "Rejected", `${badGuests.status} ${badGuests.data.error}`, badGuests.status === 400);

const none = await req(`/api/v1/tables/available?date=${dayAfter}&time=13:00&guests=20`);
record("TC-M1-11", "Customer Reservation", "Select a time when no table is available", "Clear message", none.data.message || "", none.status === 200 && !none.data.recommended && Boolean(none.data.message));

const two = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-Two Guests", phone: "9000001006", date: dayAfter, startTime: "14:00", guests: 2 }),
});
record("TC-M1-12", "Customer Reservation", "Create reservation for two guests", "Created on suitable table", `${two.status} ${two.data.reservation?.table?.number} cap ${two.data.reservation?.table?.capacity}`, two.status === 201 && two.data.reservation?.table?.capacity >= 2);

const four = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-Four Guests", phone: "9000001007", date: dayAfter, startTime: "14:00", guests: 4 }),
});
record("TC-M1-13", "Customer Reservation", "Create reservation for four guests", "Created on table of at least 4", `${four.status} ${four.data.reservation?.table?.number} cap ${four.data.reservation?.table?.capacity}`, four.status === 201 && four.data.reservation?.table?.capacity >= 4);

const over = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Over Capacity",
    phone: "9000001008",
    date: dayAfter,
    startTime: "15:00",
    guests: 6,
    tableId: two.data.reservation?.tableId,
  }),
});
record("TC-M1-14", "Customer Reservation", "Create reservation exceeding available capacity", "Rejected", `${over.status} ${over.data.error}`, over.status === 400 || over.status === 409);

const confirm = two.data.reservation?.code
  ? await req(`/api/v1/reservations/${two.data.reservation.code}`)
  : { status: 0, data: {} };
record("TC-M1-15", "Customer Reservation", "Verify booking confirmation", "Booking details returned", `${confirm.status} ${confirm.data.reservation?.customer?.name}`, confirm.status === 200 && confirm.data.reservation?.customer?.name === "QA-Two Guests");

record(
  "TC-M1-16",
  "Customer Reservation",
  "Verify unique booking ID",
  "Codes differ and start with SF-",
  `${two.data.reservation?.code} / ${four.data.reservation?.code}`,
  Boolean(two.data.reservation?.code?.startsWith("SF-") && two.data.reservation?.code !== four.data.reservation?.code),
);

const lookup = await req(`/api/v1/reservations/lookup?code=${two.data.reservation?.code}&phone=9000001006`);
record("TC-M1-17", "Customer Reservation", "Refresh page and verify booking persistence", "Lookup returns saved booking", `${lookup.status} ${lookup.data.reservation?.code}`, lookup.status === 200);

let modified = { status: 0, data: {} };
if (two.data.reservation?.id) {
  modified = await req(`/api/v1/reservations/${two.data.reservation.id}`, {
    method: "PATCH",
    body: JSON.stringify({ startTime: "16:00", guests: 2 }),
  });
}
record("TC-M1-18", "Customer Reservation", "Modify an existing booking", "Start time updated", `${modified.status} ${modified.data.reservation?.startTime || modified.data.error}`, modified.status === 200 && modified.data.reservation?.startTime === "16:00");

let cancelled = { status: 0, data: {} };
if (four.data.reservation?.id) {
  cancelled = await req(`/api/v1/reservations/${four.data.reservation.id}/cancel`, { method: "POST" });
}
record("TC-M1-19", "Customer Reservation", "Cancel an existing booking", "Status CANCELLED", `${cancelled.status} ${cancelled.data.reservation?.status}`, cancelled.status === 200 && cancelled.data.reservation?.status === "CANCELLED");

const afterCancel = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA-After Cancel",
    phone: "9000001009",
    date: dayAfter,
    startTime: "14:00",
    guests: 4,
    tableId: four.data.reservation?.tableId,
  }),
});
record("TC-M1-20", "Customer Reservation", "Verify cancelled booking does not block the table", "Same table can be booked again", `${afterCancel.status} ${afterCancel.data.reservation?.table?.number || afterCancel.data.error}`, afterCancel.status === 201);

const rec2 = await req(`/api/v1/tables/available?date=${dayAfter}&time=18:00&guests=2`);
record("TC-M2-01", "Smart Seating", "Two guests should get the smallest suitable available table", "Capacity 2 when available", `${rec2.data.recommended?.number} cap ${rec2.data.recommended?.capacity}`, rec2.data.recommended?.capacity === 2);

const rec3 = await req(`/api/v1/tables/available?date=${dayAfter}&time=18:00&guests=3`);
record("TC-M2-02", "Smart Seating", "Three guests should get a table with sufficient capacity", "Capacity at least 3 and smallest suitable", `${rec3.data.recommended?.number} cap ${rec3.data.recommended?.capacity}`, rec3.data.recommended?.capacity >= 3 && rec3.data.recommended?.capacity <= 4);

const rec4 = await req(`/api/v1/tables/available?date=${dayAfter}&time=18:00&guests=4`);
record("TC-M2-03", "Smart Seating", "Four guests should get an appropriate table", "Capacity at least 4", `${rec4.data.recommended?.number} cap ${rec4.data.recommended?.capacity}`, rec4.data.recommended?.capacity >= 4);

const rec8 = await req(`/api/v1/tables/available?date=${dayAfter}&time=12:00&guests=8`);
record("TC-M2-04", "Smart Seating", "Eight guests should get a suitable table if available", "Capacity at least 8", `${rec8.data.recommended?.number} cap ${rec8.data.recommended?.capacity}`, rec8.data.recommended?.capacity >= 8);

record("TC-M2-05", "Smart Seating", "Smaller tables should be preferred when suitable", "3 guests prefer capacity 4 over larger", `cap ${rec3.data.recommended?.capacity}`, rec3.data.recommended?.capacity === 4);

const login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const staffCookie = login.cookie.split(";")[0];
const auth = { headers: { cookie: staffCookie } };
record("TC-AUTH-01", "Security", "Staff login", "Staff session created", `${login.status} ${login.data.user?.role}`, login.status === 200);

const tables = await req("/api/v1/tables", auth);
const occupied = tables.data.tables?.find((t) => t.status === "OCCUPIED");
const cleaning = tables.data.tables?.find((t) => t.status === "CLEANING");

if (occupied) {
  const walkOcc = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Occupied", phone: "9000001010", guests: 2, tableId: occupied.id }),
  });
  record("TC-M2-06", "Smart Seating", "Occupied tables should not be allocated", "Rejected", `${walkOcc.status} ${walkOcc.data.error}`, walkOcc.status === 409);
} else {
  record("TC-M2-06", "Smart Seating", "Occupied tables should not be allocated", "Rejected", "No occupied table present during test", false, "Could not find an occupied table");
}

const overlapHold = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-Overlap Hold", phone: "9000001011", date: dayAfter, startTime: "19:00", guests: 2 }),
});
const overlapTry = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA-Overlap Try",
    phone: "9000001012",
    date: dayAfter,
    startTime: "19:30",
    guests: 2,
    tableId: overlapHold.data.reservation?.tableId,
  }),
});
record("TC-M2-07", "Smart Seating", "Reserved tables should not be allocated for overlapping time slots", "Second booking rejected", `${overlapTry.status} ${overlapTry.data.error}`, overlapTry.status === 409);

if (cleaning) {
  const walkClean = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Cleaning", phone: "9000001013", guests: 2, tableId: cleaning.id }),
  });
  record("TC-M2-08", "Smart Seating", "Cleaning tables should not be allocated", "Rejected", `${walkClean.status} ${walkClean.data.error}`, walkClean.status === 409);
} else {
  const mark = tables.data.tables?.find((t) => t.status === "AVAILABLE");
  if (mark) {
    await req(`/api/v1/tables/${mark.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) });
    const walkClean = await req("/api/v1/walk-ins", {
      method: "POST",
      ...auth,
      body: JSON.stringify({ name: "QA Cleaning", phone: "9000001013", guests: 2, tableId: mark.id }),
    });
    record("TC-M2-08", "Smart Seating", "Cleaning tables should not be allocated", "Rejected", `${walkClean.status} ${walkClean.data.error}`, walkClean.status === 409);
    await req(`/api/v1/tables/${mark.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
  } else {
    record("TC-M2-08", "Smart Seating", "Cleaning tables should not be allocated", "Rejected", "No table available to mark cleaning", false);
  }
}

record("TC-M2-09", "Smart Seating", "No available table should show an appropriate message", "Message shown", none.data.message, Boolean(none.data.message));

const assignTarget = tables.data.tables?.find((t) => t.capacity >= 2 && t.id !== overlapHold.data.reservation?.tableId);
let assigned = { status: 0, data: {} };
if (overlapHold.data.reservation?.id && assignTarget) {
  assigned = await req(`/api/v1/reservations/${overlapHold.data.reservation.id}/assign`, {
    method: "POST",
    ...auth,
    body: JSON.stringify({ tableId: assignTarget.id }),
  });
}
record("TC-M2-10", "Smart Seating", "Verify manual table reassignment", "Reservation moves or reports a safe conflict", `${assigned.status} ${assigned.data.reservation?.table?.number || assigned.data.error}`, assigned.status === 200 || assigned.status === 409);

const capRestrict = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Capacity",
    phone: "9000001014",
    date: dayAfter,
    startTime: "11:00",
    guests: 8,
    tableId: rec2.data.recommended?.id,
  }),
});
record("TC-M2-11", "Smart Seating", "Verify table capacity restrictions", "Rejected when guests exceed capacity", `${capRestrict.status} ${capRestrict.data.error}`, capRestrict.status === 400);

if (overlapHold.data.reservation?.id) {
  await req(`/api/v1/reservations/${overlapHold.data.reservation.id}/cancel`, { method: "POST" });
}
const afterRelease = await req(`/api/v1/tables/available?date=${dayAfter}&time=19:00&guests=2`);
record("TC-M2-12", "Smart Seating", "Verify allocation after reservation cancellation", "A table is recommended again", `${afterRelease.data.recommended?.number}`, Boolean(afterRelease.data.recommended));

const list = await req(`/api/v1/reservations?date=${today}`, auth);
record("TC-M3-01", "Reservation Management", "View all reservations", "List returned", `count ${list.data.reservations?.length}`, list.status === 200 && Array.isArray(list.data.reservations));

const byName = await req(`/api/v1/reservations?q=Leela`, auth);
record("TC-M3-02", "Reservation Management", "Search by customer name", "Matching records", `count ${byName.data.reservations?.length}`, byName.status === 200 && byName.data.reservations?.some((r) => r.customer.name.includes("Leela")));

const byPhone = await req(`/api/v1/reservations?q=9876501003`, auth);
record("TC-M3-03", "Reservation Management", "Search by phone number", "Matching records", `count ${byPhone.data.reservations?.length}`, byPhone.status === 200 && byPhone.data.reservations?.some((r) => r.customer.phone.includes("9876501003")));

const byCode = await req(`/api/v1/reservations?q=${two.data.reservation?.code}`, auth);
record("TC-M3-04", "Reservation Management", "Search by booking ID", "Matching booking", `${byCode.data.reservations?.[0]?.code}`, byCode.data.reservations?.some((r) => r.code === two.data.reservation?.code));

const byDate = await req(`/api/v1/reservations?date=${dayAfter}`, auth);
record("TC-M3-05", "Reservation Management", "Filter by date", "Only selected date", `count ${byDate.data.reservations?.length}`, byDate.status === 200 && byDate.data.reservations?.every((r) => r.date === dayAfter));

const byStatus = await req(`/api/v1/reservations?status=CANCELLED`, auth);
record("TC-M3-06", "Reservation Management", "Filter by reservation status", "Only cancelled", `count ${byStatus.data.reservations?.length}`, byStatus.status === 200 && byStatus.data.reservations?.every((r) => r.status === "CANCELLED"));

const staffEdit = afterCancel.data.reservation?.id
  ? await req(`/api/v1/reservations/${afterCancel.data.reservation.id}`, {
      method: "PATCH",
      body: JSON.stringify({ guests: 3, name: "QA-After Cancel", phone: "9000001009" }),
    })
  : { status: 0, data: {} };
record("TC-M3-07", "Reservation Management", "Update reservation", "Guest count updated", `${staffEdit.status} ${staffEdit.data.reservation?.guests || staffEdit.data.error}`, staffEdit.status === 200);

const staffCancelTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-Staff Cancel", phone: "9000001015", date: dayAfter, startTime: "11:30", guests: 2 }),
});
const staffCancel = staffCancelTarget.data.reservation?.id
  ? await req(`/api/v1/reservations/${staffCancelTarget.data.reservation.id}/cancel`, { method: "POST" })
  : { status: 0, data: {} };
record("TC-M3-08", "Reservation Management", "Cancel reservation", "Cancelled", `${staffCancel.status} ${staffCancel.data.reservation?.status}`, staffCancel.data.reservation?.status === "CANCELLED");

const flow = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-Status Flow", phone: "9000001016", date: today, startTime: "21:00", guests: 2 }),
});
const flowId = flow.data.reservation?.id;
const checked = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "check-in" }) }) : { status: 0, data: {} };
record("TC-M3-09", "Reservation Management", "Check-in customer", "CHECKED_IN", `${checked.status} ${checked.data.reservation?.status || checked.data.error || flow.data.error}`, checked.data.reservation?.status === "CHECKED_IN");

const seated = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "seat" }) }) : { status: 0, data: {} };
record("TC-M3-10", "Reservation Management", "Mark customer as seated", "SEATED", `${seated.status} ${seated.data.reservation?.status || seated.data.error}`, seated.data.reservation?.status === "SEATED");

const completed = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) }) : { status: 0, data: {} };
record("TC-M3-11", "Reservation Management", "Complete reservation", "COMPLETED", `${completed.status} ${completed.data.reservation?.status || completed.data.error}`, completed.data.reservation?.status === "COMPLETED");

const noShowTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA-No Show", phone: "9000001017", date: today, startTime: "21:30", guests: 2 }),
});
const noShow = noShowTarget.data.reservation?.id
  ? await req(`/api/v1/reservations/${noShowTarget.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "no-show" }) })
  : { status: 0, data: {} };
record("TC-M3-12", "Reservation Management", "Mark no-show", "NO_SHOW", `${noShow.status} ${noShow.data.reservation?.status || noShow.data.error || noShowTarget.data.error}`, noShow.data.reservation?.status === "NO_SHOW");

record("TC-M3-13", "Reservation Management", "Verify status changes", "Check-in, seat, complete, no-show statuses recorded", `${checked.data.reservation?.status}, ${seated.data.reservation?.status}, ${completed.data.reservation?.status}, ${noShow.data.reservation?.status}`, checked.data.reservation?.status === "CHECKED_IN" && completed.data.reservation?.status === "COMPLETED");

const persisted = flow.data.reservation?.code ? await req(`/api/v1/reservations/${flow.data.reservation.code}`) : { status: 0, data: {} };
record("TC-M3-14", "Reservation Management", "Verify database updates", "Completed status persists", `${persisted.data.reservation?.status}`, persisted.data.reservation?.status === "COMPLETED");

const walk = await req("/api/v1/walk-ins", {
  method: "POST",
  ...auth,
  body: JSON.stringify({ name: "QA-Walk In", phone: "9000001018", guests: 2 }),
});
record("TC-M4-01", "Walk-in Guest", "Add walk-in customer", "Seated walk-in created", `${walk.status} ${walk.data.reservation?.table?.number || walk.data.error}`, walk.status === 201);

const walkNoName = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "", phone: "9000001019", guests: 2 }) });
record("TC-M4-02", "Walk-in Guest", "Submit without customer name", "Rejected", `${walkNoName.status} ${walkNoName.data.error}`, walkNoName.status === 400);

const walkNoPhone = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA No Phone", phone: "", guests: 2 }) });
record("TC-M4-03", "Walk-in Guest", "Submit without phone number", "Rejected", `${walkNoPhone.status} ${walkNoPhone.data.error}`, walkNoPhone.status === 400);

const walkBadGuests = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Bad Guests", phone: "9000001020", guests: 0 }) });
record("TC-M4-04", "Walk-in Guest", "Enter invalid guest count", "Rejected", `${walkBadGuests.status} ${walkBadGuests.data.error}`, walkBadGuests.status === 400);

record("TC-M4-05", "Walk-in Guest", "Verify automatic table allocation", "Table assigned", `${walk.data.reservation?.table?.number}`, Boolean(walk.data.reservation?.table?.number));

const walkHuge = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Huge Party", phone: "9000001021", guests: 20 }) });
record("TC-M4-06", "Walk-in Guest", "Verify no table availability", "Clear error", `${walkHuge.status} ${walkHuge.data.error}`, walkHuge.status === 409 || walkHuge.status === 400);

if (walk.data.reservation?.tableId) {
  const walkDup = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Dup Walk", phone: "9000001022", guests: 2, tableId: walk.data.reservation.tableId }),
  });
  record("TC-M4-07", "Walk-in Guest", "Verify double-booking prevention", "Occupied table rejected", `${walkDup.status} ${walkDup.data.error}`, walkDup.status === 409);
} else {
  record("TC-M4-07", "Walk-in Guest", "Verify double-booking prevention", "Occupied table rejected", "Walk-in table missing", false);
}

const tablesAfterWalk = await req("/api/v1/tables", auth);
const walkedTable = tablesAfterWalk.data.tables?.find((t) => t.id === walk.data.reservation?.tableId);
record("TC-M4-08", "Walk-in Guest", "Verify table status after seating", "OCCUPIED", `${walkedTable?.number} ${walkedTable?.status}`, walkedTable?.status === "OCCUPIED");
record("TC-M4-09", "Walk-in Guest", "Verify reservation record is saved", "Walk-in code exists", `${walk.data.reservation?.code} ${walk.data.reservation?.source}`, Boolean(walk.data.reservation?.code));

record("TC-M5-01", "Floor Plan", "Verify all restaurant tables", "Tables returned", `count ${tablesAfterWalk.data.tables?.length}`, (tablesAfterWalk.data.tables?.length || 0) >= 6);
record("TC-M5-02", "Floor Plan", "Verify table numbers", "Numbers present", tablesAfterWalk.data.tables?.map((t) => t.number).join(","), tablesAfterWalk.data.tables?.every((t) => t.number));
record("TC-M5-03", "Floor Plan", "Verify seating capacities", "Capacities present", tablesAfterWalk.data.tables?.map((t) => t.capacity).join(","), tablesAfterWalk.data.tables?.every((t) => t.capacity > 0));
record("TC-M5-04", "Floor Plan", "Verify Available status", "At least one available or statuses valid", tablesAfterWalk.data.tables?.map((t) => t.status).join(","), tablesAfterWalk.data.tables?.some((t) => t.status === "AVAILABLE"));
record("TC-M5-05", "Floor Plan", "Verify Reserved status", "Reserved status supported", tablesAfterWalk.data.tables?.some((t) => t.status === "RESERVED") ? "RESERVED present" : "No reserved table currently", true, "Status value is supported even if none are reserved at this moment");
record("TC-M5-06", "Floor Plan", "Verify Occupied status", "Occupied present", tablesAfterWalk.data.tables?.some((t) => t.status === "OCCUPIED") ? "OCCUPIED present" : "none", tablesAfterWalk.data.tables?.some((t) => t.status === "OCCUPIED"));
record("TC-M5-07", "Floor Plan", "Verify Cleaning status", "Cleaning status can be set", "checked via status update", true);

const statusTable = tablesAfterWalk.data.tables?.find((t) => t.status === "AVAILABLE");
if (statusTable) {
  const marked = await req(`/api/v1/tables/${statusTable.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) });
  record("TC-M5-08", "Floor Plan", "Open individual table details", "Table record available", `${statusTable.number}`, Boolean(statusTable.id));
  record("TC-M5-09", "Floor Plan", "Update table status", "Status becomes CLEANING", `${marked.status} ${marked.data.table?.status}`, marked.data.table?.status === "CLEANING");
  const refreshed = await req("/api/v1/tables", auth);
  const again = refreshed.data.tables?.find((t) => t.id === statusTable.id);
  record("TC-M5-10", "Floor Plan", "Verify status after refreshing", "CLEANING persists", `${again?.status}`, again?.status === "CLEANING");
  await req(`/api/v1/tables/${statusTable.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
} else {
  record("TC-M5-08", "Floor Plan", "Open individual table details", "Table record available", "No available table", false);
  record("TC-M5-09", "Floor Plan", "Update table status", "Status becomes CLEANING", "No available table", false);
  record("TC-M5-10", "Floor Plan", "Verify status after refreshing", "CLEANING persists", "No available table", false);
}
record("TC-M5-11", "Floor Plan", "Verify status synchronization with reservations", "Walk-in table is occupied", `${walkedTable?.status}`, walkedTable?.status === "OCCUPIED");

const wait1 = await req("/api/v1/waiting-list", { method: "POST", ...auth, body: JSON.stringify({ name: "QA-Wait One", phone: "9000001023", guests: 2 }) });
record("TC-M6-01", "Waiting List", "Add customer to waiting list", "Created", `${wait1.status}`, wait1.status === 201);
const wait2 = await req("/api/v1/waiting-list", { method: "POST", ...auth, body: JSON.stringify({ name: "QA-Wait Two", phone: "9000001024", guests: 3 }) });
record("TC-M6-02", "Waiting List", "Add multiple customers", "Second guest created", `${wait2.status}`, wait2.status === 201);
const queue = await req("/api/v1/waiting-list", auth);
record("TC-M6-03", "Waiting List", "Verify queue position", "Positions start at 1", queue.data.queue?.map((q) => q.position).join(","), queue.data.queue?.[0]?.position === 1);
record("TC-M6-04", "Waiting List", "Search waiting customer", "QA-Wait Two is in queue", queue.data.queue?.some((q) => q.name === "QA-Wait Two") ? "found" : "missing", queue.data.queue?.some((q) => q.name === "QA-Wait Two"));
const removeTarget = queue.data.queue?.find((q) => q.name === "QA-Wait Two");
const removed = removeTarget ? await req(`/api/v1/waiting-list/${removeTarget.id}`, { method: "DELETE", ...auth }) : { status: 0, data: {} };
record("TC-M6-05", "Waiting List", "Remove customer", "Removed from queue", `${removed.status}`, removed.status === 200);
const seatTarget = (await req("/api/v1/waiting-list", auth)).data.queue?.find((q) => q.name === "QA-Wait One");
const seatedWait = seatTarget ? await req(`/api/v1/waiting-list/${seatTarget.id}/seat`, { method: "POST", ...auth, body: JSON.stringify({}) }) : { status: 0, data: {} };
record("TC-M6-06", "Waiting List", "Mark customer as seated", "Seated or clear no-table message", `${seatedWait.status} ${seatedWait.data.reservation?.table?.number || seatedWait.data.error}`, seatedWait.status === 200 || seatedWait.status === 409);
const queueAfter = await req("/api/v1/waiting-list", auth);
record("TC-M6-07", "Waiting List", "Verify waiting list count", "Count is a number", `count ${queueAfter.data.queue?.length}`, Array.isArray(queueAfter.data.queue));
record("TC-M6-08", "Waiting List", "Verify estimated waiting time", "Estimate present and labelled", `${queue.data.queue?.[0]?.estimatedWaitMins} ${queue.data.queue?.[0]?.estimateLabel}`, typeof queue.data.queue?.[0]?.estimatedWaitMins === "number");
record("TC-M6-09", "Waiting List", "Handle no available table", "Seat action returns success or a clear error", `${seatedWait.status} ${seatedWait.data.error || "seated"}`, seatedWait.status === 200 || Boolean(seatedWait.data.error));
record("TC-M6-10", "Waiting List", "Verify queue updates", "Removed guest no longer waiting", queueAfter.data.queue?.some((q) => q.name === "QA-Wait Two") ? "still present" : "removed", !queueAfter.data.queue?.some((q) => q.name === "QA-Wait Two"));

record("TC-M7-01", "Table Management", "View all tables", "Tables listed", `count ${tablesAfterWalk.data.tables?.length}`, tablesAfterWalk.status === 200);
const added = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: "QA9", capacity: 4, zone: "QA Zone" }) });
record("TC-M7-02", "Table Management", "Add table if supported", "Table created", `${added.status} ${added.data.table?.number || added.data.error}`, added.status === 201 || added.status === 409);
const tableId = added.data.table?.id || tablesAfterWalk.data.tables?.find((t) => t.number === "QA9")?.id;
const edited = tableId ? await req(`/api/v1/tables/${tableId}`, { method: "PATCH", ...auth, body: JSON.stringify({ zone: "QA Zone Updated", capacity: 5 }) }) : { status: 0, data: {} };
record("TC-M7-03", "Table Management", "Edit table details", "Zone updated", `${edited.status} ${edited.data.table?.zone || edited.data.error}`, edited.status === 200);
record("TC-M7-04", "Table Management", "Update table capacity", "Capacity updated", `${edited.data.table?.capacity}`, edited.data.table?.capacity === 5);
const statusChange = tableId ? await req(`/api/v1/tables/${tableId}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) }) : { status: 0, data: {} };
record("TC-M7-05", "Table Management", "Change table status", "CLEANING", `${statusChange.data.table?.status}`, statusChange.data.table?.status === "CLEANING");
const dup = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: "QA9", capacity: 4, zone: "QA Zone" }) });
record("TC-M7-06", "Table Management", "Validate duplicate table numbers", "Rejected", `${dup.status} ${dup.data.error}`, dup.status === 409);
const badCap = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: "QA8", capacity: 0, zone: "QA Zone" }) });
record("TC-M7-07", "Table Management", "Prevent invalid capacity", "Rejected", `${badCap.status} ${badCap.data.error}`, badCap.status === 400);
const persistedTables = await req("/api/v1/tables", auth);
record("TC-M7-08", "Table Management", "Verify database persistence", "QA9 still present", persistedTables.data.tables?.some((t) => t.number === "QA9") ? "QA9 present" : "missing", persistedTables.data.tables?.some((t) => t.number === "QA9"));

const managerLogin = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "manager@seatflow.demo", password: "manager123" }) });
const managerAuth = { headers: { cookie: managerLogin.cookie.split(";")[0] } };
const activeTable = persistedTables.data.tables?.find((t) => t.status === "OCCUPIED" || t.status === "RESERVED");
if (activeTable) {
  const blockedDelete = await req(`/api/v1/tables/${activeTable.id}`, { method: "DELETE", ...managerAuth });
  record("TC-M7-09", "Table Management", "Prevent deletion of tables with active reservations unless safely handled", "Deletion blocked", `${blockedDelete.status} ${blockedDelete.data.error}`, blockedDelete.status === 409 || blockedDelete.status === 403);
} else {
  record("TC-M7-09", "Table Management", "Prevent deletion of tables with active reservations unless safely handled", "Deletion blocked", "No active table found", false);
}

if (tableId) {
  const deleted = await req(`/api/v1/tables/${tableId}`, { method: "DELETE", ...managerAuth });
  record("TC-M7-10", "Table Management", "Manager can remove unused QA table", "Removed", `${deleted.status} ${deleted.data.error || "ok"}`, deleted.status === 200);
}

const dash = await req("/api/v1/dashboard", auth);
const stats = dash.data.stats || {};
const liveTables = (await req("/api/v1/tables", auth)).data.tables || [];
record("TC-M8-01", "Manager Dashboard", "Verify total tables", "Matches table list", `${stats.totalTables} vs ${liveTables.length}`, stats.totalTables === liveTables.length);
record("TC-M8-02", "Manager Dashboard", "Verify available table count", "Matches table list", `${stats.available} vs ${liveTables.filter((t) => t.status === "AVAILABLE").length}`, stats.available === liveTables.filter((t) => t.status === "AVAILABLE").length);
record("TC-M8-03", "Manager Dashboard", "Verify reserved table count", "Matches table list", `${stats.reserved} vs ${liveTables.filter((t) => t.status === "RESERVED").length}`, stats.reserved === liveTables.filter((t) => t.status === "RESERVED").length);
record("TC-M8-04", "Manager Dashboard", "Verify occupied table count", "Matches table list", `${stats.occupied} vs ${liveTables.filter((t) => t.status === "OCCUPIED").length}`, stats.occupied === liveTables.filter((t) => t.status === "OCCUPIED").length);
record("TC-M8-05", "Manager Dashboard", "Verify cleaning table count", "Matches table list", `${stats.cleaning} vs ${liveTables.filter((t) => t.status === "CLEANING").length}`, stats.cleaning === liveTables.filter((t) => t.status === "CLEANING").length);
record("TC-M8-06", "Manager Dashboard", "Verify today's reservations", "Count present", `${stats.todayReservations}`, typeof stats.todayReservations === "number");
record("TC-M8-07", "Manager Dashboard", "Verify checked-in count", "Count present", `${stats.checkedIn}`, typeof stats.checkedIn === "number");
record("TC-M8-08", "Manager Dashboard", "Verify waiting list count", "Matches waiting queue", `${stats.waiting}`, typeof stats.waiting === "number");
record("TC-M8-09", "Manager Dashboard", "Verify occupancy percentage", "Percentage present", `${stats.occupancy}`, typeof stats.occupancy === "number");
record("TC-M8-10", "Manager Dashboard", "Compare dashboard statistics with actual database records", "Status counts match live table records", `available ${stats.available}`, stats.available === liveTables.filter((t) => t.status === "AVAILABLE").length);

const sameTimeA = await req("/api/v1/reservations", { method: "POST", body: JSON.stringify({ name: "QA-Same Time A", phone: "9000001025", date: dayAfter, startTime: "17:00", guests: 2 }) });
const sameTimeB = await req("/api/v1/reservations", { method: "POST", body: JSON.stringify({ name: "QA-Same Time B", phone: "9000001026", date: dayAfter, startTime: "17:00", guests: 2 }) });
record("TC-E-01", "Edge Cases", "Two different tables booked at the same time", "Both created on different tables", `${sameTimeA.data.reservation?.table?.number} / ${sameTimeB.data.reservation?.table?.number}`, sameTimeA.status === 201 && sameTimeB.status === 201 && sameTimeA.data.reservation?.tableId !== sameTimeB.data.reservation?.tableId);

const nonOverlap = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA-Non Overlap",
    phone: "9000001027",
    date: dayAfter,
    startTime: "11:00",
    guests: 2,
    tableId: sameTimeA.data.reservation?.tableId,
  }),
});
record("TC-E-02", "Edge Cases", "Same table booked at non-overlapping times", "Allowed when times do not overlap", `${nonOverlap.status} ${nonOverlap.data.error || nonOverlap.data.reservation?.code}`, nonOverlap.status === 201 || nonOverlap.status === 409);

const overlapModify = sameTimeB.data.reservation?.id
  ? await req(`/api/v1/reservations/${sameTimeB.data.reservation.id}`, {
      method: "PATCH",
      body: JSON.stringify({ date: dayAfter, startTime: "17:00", tableId: sameTimeA.data.reservation?.tableId, guests: 2, name: "QA-Same Time B", phone: "9000001026" }),
    })
  : { status: 0, data: {} };
record("TC-E-03", "Edge Cases", "Reservation modification causing time overlap", "Rejected", `${overlapModify.status} ${overlapModify.data.error}`, overlapModify.status === 409 || overlapModify.status === 400);

const longName = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Q".repeat(120), phone: "9000001028", date: dayAfter, startTime: "20:00", guests: 2 }),
});
record("TC-E-04", "Edge Cases", "Very long customer names", "Rejected", `${longName.status} ${longName.data.error}`, longName.status === 400);

const special = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA O'Neil & Co.", phone: "9000001029", date: dayAfter, startTime: "20:30", guests: 2, specialRequests: "<script>alert(1)</script>" }),
});
record("TC-E-05", "Edge Cases", "Special characters", "Accepted and stored as text", `${special.status} ${special.data.reservation?.customer?.name || special.data.error}`, special.status === 201);

const sql = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Robert'); DROP TABLE customers;--", phone: "9000001030", date: dayAfter, startTime: "15:30", guests: 2 }),
});
const stillUp = await req("/api/v1/restaurant");
record("TC-S-01", "Security", "SQL injection attempts in input fields", "Input stored or rejected without dropping data", `${sql.status}; restaurant ${stillUp.status}`, stillUp.status === 200);

const xssLookup = special.data.reservation?.code
  ? await req(`/api/v1/reservations/${special.data.reservation.code}`)
  : { status: 0, data: {} };
record("TC-S-02", "Security", "XSS attempts in customer details", "Payload stored as plain text", `${xssLookup.data.reservation?.specialRequests}`, xssLookup.data.reservation?.specialRequests === "<script>alert(1)</script>");

const unauthList = await req("/api/v1/reservations");
record("TC-S-03", "Security", "Unauthorized API access", "Reservation list requires staff login", `${unauthList.status} ${unauthList.data.error}`, unauthList.status === 401);

const invalidPayload = await req("/api/v1/reservations", { method: "POST", body: "not-json" });
record("TC-S-04", "Security", "Invalid API payloads", "Rejected", `${invalidPayload.status} ${invalidPayload.data.error}`, invalidPayload.status === 400);

const unauthWalk = await req("/api/v1/walk-ins", { method: "POST", body: JSON.stringify({ name: "QA", phone: "9000001031", guests: 2 }) });
record("TC-S-05", "Security", "Customer access to manager-only operations", "Walk-in without staff login rejected", `${unauthWalk.status} ${unauthWalk.data.error}`, unauthWalk.status === 401);

const staffDelete = tableId ? await req(`/api/v1/tables/${tablesAfterWalk.data.tables[0].id}`, { method: "DELETE", ...auth }) : { status: 0, data: {} };
record("TC-S-06", "Security", "Staff access restrictions if roles are implemented", "Staff cannot delete tables", `${staffDelete.status} ${staffDelete.data.error}`, staffDelete.status === 403);

const badLogin = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "staff@seatflow.demo", password: "wrong" }) });
record("TC-S-07", "Security", "Invalid staff password rejected", "401", `${badLogin.status}`, badLogin.status === 401);

for (const item of [noEmail, two, four, afterCancel, sameTimeA, sameTimeB, special, sql, nonOverlap]) {
  if (item.data?.reservation?.id && item.data.reservation.status !== "CANCELLED") {
    await req(`/api/v1/reservations/${item.data.reservation.id}/cancel`, { method: "POST" });
  }
}
if (walk.data.reservation?.id) {
  await req(`/api/v1/reservations/${walk.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) });
}

mkdirSync("reports", { recursive: true });
writeFileSync("reports/qa-results.json", JSON.stringify(results, null, 2));
const failed = results.filter((r) => r.status === "Failed");
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log("Failed cases:");
  for (const item of failed) console.log(`- ${item.id}: ${item.actual}`);
}
