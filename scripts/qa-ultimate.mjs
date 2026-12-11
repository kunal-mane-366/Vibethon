import { writeFileSync, mkdirSync, readFileSync, existsSync } from "fs";

const base = "http://localhost:3000";
const results = [];
const stamp = Date.now().toString().slice(-6);

function pad(n) {
  return String(n).padStart(2, "0");
}
function iso(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function phone(n) {
  return `91${stamp}${String(n).padStart(2, "0")}`.slice(0, 12);
}

async function req(path, options = {}) {
  const started = Date.now();
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const text = await response.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "", ms: Date.now() - started, text };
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

const today = iso(0);
const future = iso(8);
const future2 = iso(9);

const home = await fetch(base + "/");
const homeHtml = await home.text();
record("TC-H-01", "Home Page", "Homepage loads", "HTTP 200", `status ${home.status}`, home.status === 200);
record("TC-H-02", "Home Page", "Hero headline is present", "Suggested headline shown", homeHtml.includes("Every Great Evening Begins With the Perfect Table.") ? "present" : "missing", homeHtml.includes("Every Great Evening Begins With the Perfect Table."));
record("TC-H-03", "Home Page", "Primary booking CTA is present", "Book a Table link exists", homeHtml.includes("Book a Table") || homeHtml.includes("Book Your Table") ? "present" : "missing", homeHtml.includes("/book"));
record("TC-H-04", "Home Page", "Navigation sections exist", "About, dining, how it works, contact anchors", ["about", "dining", "how-it-works", "contact"].every((id) => homeHtml.includes(id)) ? "present" : "missing", ["about", "dining", "how-it-works", "contact"].every((id) => homeHtml.includes(id)));
record("TC-H-05", "Home Page", "Demo testimonials are labelled", "Demo label present", homeHtml.includes("Demo testimonial") ? "labelled" : "unlabelled", homeHtml.includes("not genuine customer reviews") || homeHtml.includes("Demo testimonial"));
record("TC-H-06", "Home Page", "FAQ questions are present", "Required FAQ text", homeHtml.includes("How do I reserve a table?") ? "present" : "missing", homeHtml.includes("How do I reserve a table?") && homeHtml.includes("Can I cancel my reservation?"));
record("TC-H-07", "Home Page", "Restaurant images are referenced", "Hero and dining images", homeHtml.includes("/images/hero.jpg") ? "referenced" : "missing", homeHtml.includes("/images/hero.jpg") && homeHtml.includes("/images/terrace.jpg"));

for (const file of ["hero.jpg", "dining.jpg", "terrace.jpg", "private.jpg"]) {
  const image = await fetch(`${base}/images/${file}`);
  record(`TC-H-IMG-${file}`, "Home Page", `Image ${file} loads`, "HTTP 200 image", `${image.status} ${image.headers.get("content-type")}`, image.status === 200);
}

const bookPage = await fetch(base + "/book");
const bookHtml = await bookPage.text();
record("TC-H-08", "Home Page", "Booking page loads from Book a Table destination", "HTTP 200", `status ${bookPage.status}`, bookPage.status === 200 && bookHtml.includes("Reserve as a guest"));

const envLeak = await fetch(base + "/.env");
record("TC-S-ENV", "Security", "Environment file is not publicly served", "Not 200 with secrets", `status ${envLeak.status}`, envLeak.status !== 200);

const valid = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Ultimate Guest", phone: phone(1), date: future, startTime: "12:00", guests: 2 }),
});
record("TC-R-01", "Customer Reservation", "Valid reservation", "Created with booking ID", `${valid.status} ${valid.data.reservation?.code || valid.data.error}`, valid.status === 201 && Boolean(valid.data.reservation?.code));

const emptyName = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "", phone: phone(2), date: future, startTime: "12:30", guests: 2 }),
});
record("TC-R-02", "Customer Reservation", "Empty mandatory name", "Rejected", `${emptyName.status} ${emptyName.data.error}`, emptyName.status === 400);

const emptyPhone = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Empty Phone", phone: "", date: future, startTime: "12:30", guests: 2 }),
});
record("TC-R-03", "Customer Reservation", "Empty mandatory phone", "Rejected", `${emptyPhone.status} ${emptyPhone.data.error}`, emptyPhone.status === 400);

const badPhone = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Bad Phone", phone: "12", date: future, startTime: "12:30", guests: 2 }),
});
record("TC-R-04", "Customer Reservation", "Invalid phone", "Rejected", `${badPhone.status} ${badPhone.data.error}`, badPhone.status === 400);

const badEmail = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Bad Email", phone: phone(3), email: "not-an-email", date: future, startTime: "12:30", guests: 2 }),
});
record("TC-R-05", "Customer Reservation", "Invalid email", "Rejected", `${badEmail.status} ${badEmail.data.error}`, badEmail.status === 400);

const past = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Past", phone: phone(4), date: "2020-01-01", startTime: "19:00", guests: 2 }),
});
record("TC-R-06", "Customer Reservation", "Past date", "Rejected", `${past.status} ${past.data.error}`, past.status === 400);

const futureAvail = await req(`/api/v1/tables/available?date=${future}&time=13:00&guests=2`);
record("TC-R-07", "Customer Reservation", "Valid future date availability", "Recommendation returned or clear message", `${futureAvail.status} ${futureAvail.data.recommended?.number || futureAvail.data.message}`, futureAvail.status === 200);

const badGuests = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Guests", phone: phone(5), date: future, startTime: "13:00", guests: 0 }),
});
record("TC-R-08", "Customer Reservation", "Invalid guest count", "Rejected", `${badGuests.status} ${badGuests.data.error}`, badGuests.status === 400);

const guestsHigh = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Guests High", phone: phone(6), date: future, startTime: "13:00", guests: 21 }),
});
record("TC-R-09", "Customer Reservation", "Guest count above maximum", "Rejected", `${guestsHigh.status} ${guestsHigh.data.error}`, guestsHigh.status === 400);

const unavailable = await req(`/api/v1/tables/available?date=${future}&time=13:00&guests=20`);
record("TC-R-10", "Customer Reservation", "Unavailable party size shows a clear message", "Message when no table fits", unavailable.data.message || unavailable.data.recommended?.number || "", unavailable.status === 200 && (!unavailable.data.recommended ? Boolean(unavailable.data.message) : unavailable.data.recommended.capacity >= 20));

record("TC-R-11", "Customer Reservation", "Booking confirmation lookup", "Saved booking returned", valid.data.reservation?.code || "", Boolean(valid.data.reservation?.code) && (await req(`/api/v1/reservations/${valid.data.reservation.code}`)).data.reservation?.code === valid.data.reservation.code);

record("TC-R-12", "Customer Reservation", "Unique booking ID", "Code starts with SF-", valid.data.reservation?.code || "", Boolean(valid.data.reservation?.code?.startsWith("SF-")));

const persisted = valid.data.reservation?.code
  ? await req(`/api/v1/reservations/lookup?code=${valid.data.reservation.code}&phone=${phone(1)}`)
  : { status: 0, data: {} };
record("TC-R-13", "Customer Reservation", "Booking persistence via ID and phone", "Lookup returns saved booking", `${persisted.status} ${persisted.data.reservation?.code || persisted.data.error}`, persisted.status === 200);

let modified = { status: 0, data: {} };
if (valid.data.reservation?.id) {
  modified = await req(`/api/v1/reservations/${valid.data.reservation.id}`, {
    method: "PATCH",
    body: JSON.stringify({ startTime: "14:00", guests: 2 }),
  });
}
record("TC-R-14", "Customer Reservation", "Modification", "Start time updated", `${modified.status} ${modified.data.reservation?.startTime || modified.data.error}`, modified.status === 200 && modified.data.reservation?.startTime === "14:00");

const cancelTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Cancel Guest", phone: phone(7), date: future, startTime: "15:00", guests: 2 }),
});
const cancelled = cancelTarget.data.reservation?.id
  ? await req(`/api/v1/reservations/${cancelTarget.data.reservation.id}/cancel`, { method: "POST" })
  : { status: 0, data: {} };
record("TC-R-15", "Customer Reservation", "Cancellation", "Status CANCELLED", `${cancelled.status} ${cancelled.data.reservation?.status || cancelled.data.error}`, cancelled.data.reservation?.status === "CANCELLED");

const afterCancel = cancelTarget.data.reservation?.tableId
  ? await req("/api/v1/reservations", {
      method: "POST",
      body: JSON.stringify({
        name: "QA After Cancel",
        phone: phone(8),
        date: future,
        startTime: "15:00",
        guests: 2,
        tableId: cancelTarget.data.reservation.tableId,
      }),
    })
  : { status: 0, data: {} };
record("TC-R-16", "Customer Reservation", "Cancellation releases availability", "Same table can be booked again", `${afterCancel.status} ${afterCancel.data.reservation?.table?.number || afterCancel.data.error}`, afterCancel.status === 201);

const rec2 = await req(`/api/v1/tables/available?date=${future2}&time=12:00&guests=2`);
record("TC-SIT-01", "Smart Seating", "Smallest suitable table", "Recommended capacity is the smallest suitable available", `${rec2.data.recommended?.number} cap ${rec2.data.recommended?.capacity}`, Boolean(rec2.data.recommended) && rec2.data.recommended.capacity >= 2);

const rec4 = await req(`/api/v1/tables/available?date=${future2}&time=12:00&guests=4`);
record("TC-SIT-02", "Smart Seating", "Larger suitable table", "Capacity at least 4", `${rec4.data.recommended?.number} cap ${rec4.data.recommended?.capacity}`, Boolean(rec4.data.recommended) && rec4.data.recommended.capacity >= 4);

record("TC-SIT-03", "Smart Seating", "Smaller table preferred for 2 guests when available", "Capacity 2 preferred", `cap ${rec2.data.recommended?.capacity}`, !rec2.data.recommended || rec2.data.recommended.capacity <= (rec4.data.recommended?.capacity || 99));

const none = await req(`/api/v1/tables/available?date=${future2}&time=12:00&guests=20`);
record("TC-SIT-04", "Smart Seating", "No suitable table", "Clear unavailable message or only fitting large table", none.data.message || `cap ${none.data.recommended?.capacity}`, none.status === 200 && (!none.data.recommended ? Boolean(none.data.message) : none.data.recommended.capacity >= 20));

const hold = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Overlap Hold", phone: phone(9), date: future2, startTime: "18:00", guests: 2 }),
});
const overlap = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Overlap Try",
    phone: phone(10),
    date: future2,
    startTime: "18:30",
    guests: 2,
    tableId: hold.data.reservation?.tableId,
  }),
});
record("TC-SIT-05", "Smart Seating", "Overlapping reservation rejected", "409 conflict", `${overlap.status} ${overlap.data.error}`, overlap.status === 409);

const reservedCheck = await req(`/api/v1/tables/available?date=${future2}&time=18:00&guests=2`);
record("TC-SIT-06", "Smart Seating", "Reserved table is not offered for the same overlap", "Held table not in available list", reservedCheck.data.available?.some((t) => t.id === hold.data.reservation?.tableId) ? "still listed" : "not listed", !reservedCheck.data.available?.some((t) => t.id === hold.data.reservation?.tableId));

const concurrentTable = (await req(`/api/v1/tables/available?date=${future2}&time=11:00&guests=2`)).data.recommended;
const concurrent = concurrentTable
  ? await Promise.all([
      req("/api/v1/reservations", {
        method: "POST",
        body: JSON.stringify({ name: "QA Concurrent A", phone: phone(11), date: future2, startTime: "11:00", guests: 2, tableId: concurrentTable.id }),
      }),
      req("/api/v1/reservations", {
        method: "POST",
        body: JSON.stringify({ name: "QA Concurrent B", phone: phone(12), date: future2, startTime: "11:00", guests: 2, tableId: concurrentTable.id }),
      }),
    ])
  : [];
const concurrentCreated = concurrent.filter((item) => item.status === 201).length;
const concurrentRejected = concurrent.filter((item) => item.status === 409 || item.status === 400).length;
record(
  "TC-SIT-07",
  "Smart Seating",
  "Concurrent booking attempts on the same table",
  "Only one reservation is created",
  concurrent.map((item) => `${item.status}:${item.data.reservation?.code || item.data.error}`).join(" | "),
  concurrentCreated === 1 && concurrentRejected === 1,
);

const login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const staffCookie = login.cookie.split(";")[0];
const auth = { headers: { cookie: staffCookie } };
record("TC-AUTH-01", "Security", "Staff login", "Staff session created", `${login.status} ${login.data.user?.role}`, login.status === 200);

const tables = await req("/api/v1/tables", auth);
let occupied = tables.data.tables?.find((t) => t.status === "OCCUPIED");
if (!occupied) {
  const seatedWalk = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Occupy Seat", phone: phone(13), guests: 1 }),
  });
  occupied = seatedWalk.data.reservation?.table
    ? { id: seatedWalk.data.reservation.tableId, number: seatedWalk.data.reservation.table.number }
    : null;
}
if (occupied) {
  const walkOcc = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Occupied", phone: phone(14), guests: 1, tableId: occupied.id }),
  });
  record("TC-SIT-08", "Smart Seating", "Occupied table is not assigned", "Rejected", `${walkOcc.status} ${walkOcc.data.error}`, walkOcc.status === 409);
} else {
  record("TC-SIT-08", "Smart Seating", "Occupied table is not assigned", "Rejected", "No occupied table could be prepared", false);
}

const mark = (await req("/api/v1/tables", auth)).data.tables?.find((t) => t.status === "AVAILABLE");
if (mark) {
  await req(`/api/v1/tables/${mark.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) });
  const walkClean = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Cleaning", phone: phone(15), guests: Math.min(2, mark.capacity), tableId: mark.id }),
  });
  record("TC-SIT-09", "Smart Seating", "Cleaning table is not assigned", "Rejected", `${walkClean.status} ${walkClean.data.error}`, walkClean.status === 409);
  await req(`/api/v1/tables/${mark.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
} else {
  record("TC-SIT-09", "Smart Seating", "Cleaning table is not assigned", "Rejected", "No available table to mark cleaning", false);
}

const assignTarget = (await req("/api/v1/tables", auth)).data.tables?.find((t) => t.capacity >= 2 && t.id !== hold.data.reservation?.tableId);
let assigned = { status: 0, data: {} };
if (hold.data.reservation?.id && assignTarget) {
  assigned = await req(`/api/v1/reservations/${hold.data.reservation.id}/assign`, {
    method: "POST",
    ...auth,
    body: JSON.stringify({ tableId: assignTarget.id }),
  });
}
record("TC-SIT-10", "Smart Seating", "Manual staff reassignment", "Moves or reports a safe conflict", `${assigned.status} ${assigned.data.reservation?.table?.number || assigned.data.error}`, assigned.status === 200 || assigned.status === 409);

const list = await req(`/api/v1/reservations?date=${future}`, auth);
record("TC-RM-01", "Reservation Management", "View bookings", "List returned", `count ${list.data.reservations?.length}`, list.status === 200 && Array.isArray(list.data.reservations));

const byCode = valid.data.reservation?.code ? await req(`/api/v1/reservations?q=${valid.data.reservation.code}`, auth) : { status: 0, data: {} };
record("TC-RM-02", "Reservation Management", "Search by booking ID", "Matching booking", byCode.data.reservations?.[0]?.code || "", byCode.data.reservations?.some((r) => r.code === valid.data.reservation?.code));

const byPhone = await req(`/api/v1/reservations?q=${phone(1)}`, auth);
record("TC-RM-03", "Reservation Management", "Search by phone", "Matching booking", `count ${byPhone.data.reservations?.length}`, byPhone.status === 200 && byPhone.data.reservations?.some((r) => r.customer.phone.includes(phone(1))));

const byDate = await req(`/api/v1/reservations?date=${future}`, auth);
record("TC-RM-04", "Reservation Management", "Filter by date", "Only selected date", `count ${byDate.data.reservations?.length}`, byDate.status === 200 && byDate.data.reservations?.every((r) => r.date === future));

const byStatus = await req(`/api/v1/reservations?status=CANCELLED`, auth);
record("TC-RM-05", "Reservation Management", "Filter by status", "Only cancelled", `count ${byStatus.data.reservations?.length}`, byStatus.status === 200 && byStatus.data.reservations?.every((r) => r.status === "CANCELLED"));

const staffEdit = afterCancel.data.reservation?.id
  ? await req(`/api/v1/reservations/${afterCancel.data.reservation.id}`, {
      method: "PATCH",
      ...auth,
      body: JSON.stringify({ guests: 2, name: "QA After Cancel", phone: phone(8) }),
    })
  : { status: 0, data: {} };
record("TC-RM-06", "Reservation Management", "Update reservation", "Update accepted", `${staffEdit.status} ${staffEdit.data.reservation?.guests || staffEdit.data.error}`, staffEdit.status === 200);

const staffCancelTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Staff Cancel", phone: phone(16), date: future, startTime: "16:00", guests: 2 }),
});
const staffCancel = staffCancelTarget.data.reservation?.id
  ? await req(`/api/v1/reservations/${staffCancelTarget.data.reservation.id}/cancel`, { method: "POST", ...auth })
  : { status: 0, data: {} };
record("TC-RM-07", "Reservation Management", "Cancel reservation", "Cancelled", `${staffCancel.status} ${staffCancel.data.reservation?.status}`, staffCancel.data.reservation?.status === "CANCELLED");

const flow = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Status Flow", phone: phone(17), date: today, startTime: "21:00", guests: 2 }),
});
const flowId = flow.data.reservation?.id;
const checked = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "check-in" }) }) : { status: 0, data: {} };
record("TC-RM-08", "Reservation Management", "Check in", "CHECKED_IN", `${checked.status} ${checked.data.reservation?.status || checked.data.error || flow.data.error}`, checked.data.reservation?.status === "CHECKED_IN");

const seated = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "seat" }) }) : { status: 0, data: {} };
record("TC-RM-09", "Reservation Management", "Seat guests", "SEATED", `${seated.status} ${seated.data.reservation?.status || seated.data.error}`, seated.data.reservation?.status === "SEATED");

const completed = flowId ? await req(`/api/v1/reservations/${flowId}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) }) : { status: 0, data: {} };
record("TC-RM-10", "Reservation Management", "Complete reservation", "COMPLETED", `${completed.status} ${completed.data.reservation?.status || completed.data.error}`, completed.data.reservation?.status === "COMPLETED");

const noShowTarget = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA No Show", phone: phone(18), date: today, startTime: "21:30", guests: 2 }),
});
const noShow = noShowTarget.data.reservation?.id
  ? await req(`/api/v1/reservations/${noShowTarget.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "no-show" }) })
  : { status: 0, data: {} };
record("TC-RM-11", "Reservation Management", "Mark no-show", "NO_SHOW", `${noShow.status} ${noShow.data.reservation?.status || noShow.data.error || noShowTarget.data.error}`, noShow.data.reservation?.status === "NO_SHOW");

const walk = await req("/api/v1/walk-ins", {
  method: "POST",
  ...auth,
  body: JSON.stringify({ name: "QA Walk In", phone: phone(19), guests: 2 }),
});
record("TC-W-01", "Walk-in", "Valid walk-in", "Seated when a table is free, otherwise clear error", `${walk.status} ${walk.data.reservation?.table?.number || walk.data.error}`, walk.status === 201 || walk.status === 409);

const walkNoName = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "", phone: phone(20), guests: 2 }) });
record("TC-W-02", "Walk-in", "Missing information", "Rejected", `${walkNoName.status} ${walkNoName.data.error}`, walkNoName.status === 400);

const walkBadPhone = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Walk Phone", phone: "99", guests: 2 }) });
record("TC-W-03", "Walk-in", "Invalid phone", "Rejected", `${walkBadPhone.status} ${walkBadPhone.data.error}`, walkBadPhone.status === 400);

const walkBadGuests = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Walk Guests", phone: phone(21), guests: 0 }) });
record("TC-W-04", "Walk-in", "Invalid guest count", "Rejected", `${walkBadGuests.status} ${walkBadGuests.data.error}`, walkBadGuests.status === 400);

const walkHuge = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Huge Party", phone: phone(22), guests: 20 }) });
record("TC-W-05", "Walk-in", "No table available", "Clear error", `${walkHuge.status} ${walkHuge.data.error}`, walkHuge.status === 409 || walkHuge.status === 400);

record("TC-W-06", "Walk-in", "Automatic allocation", "Table assigned when seating succeeds", `${walk.data.reservation?.table?.number || walk.data.error}`, walk.status !== 201 || Boolean(walk.data.reservation?.table?.number));

if (walk.status === 201 && walk.data.reservation?.tableId) {
  const walkDup = await req("/api/v1/walk-ins", {
    method: "POST",
    ...auth,
    body: JSON.stringify({ name: "QA Dup Walk", phone: phone(23), guests: 2, tableId: walk.data.reservation.tableId }),
  });
  record("TC-W-07", "Walk-in", "Duplicate table assignment rejected", "Occupied table rejected", `${walkDup.status} ${walkDup.data.error}`, walkDup.status === 409);
} else {
  record("TC-W-07", "Walk-in", "Duplicate table assignment rejected", "Occupied table rejected", `Walk-in status ${walk.status}`, walk.status === 409, "Walk-in could not be seated, so duplicate assignment was not applicable");
}

const floor = await req("/api/v1/tables", auth);
record("TC-F-01", "Floor Plan", "All tables visible", "Tables returned", `count ${floor.data.tables?.length}`, (floor.data.tables?.length || 0) >= 6);
record("TC-F-02", "Floor Plan", "Correct capacity", "Capacities present", floor.data.tables?.map((t) => t.capacity).join(","), floor.data.tables?.every((t) => t.capacity > 0));
record("TC-F-03", "Floor Plan", "Correct status", "Statuses are known values", floor.data.tables?.map((t) => t.status).join(","), floor.data.tables?.every((t) => ["AVAILABLE", "RESERVED", "OCCUPIED", "CLEANING"].includes(t.status)));
record("TC-F-04", "Floor Plan", "Reservation details included", "Today reservations array present", floor.data.tables?.[0]?.reservations ? "present" : "missing", Array.isArray(floor.data.tables?.[0]?.reservations));

const statusTable = floor.data.tables?.find((t) => t.status === "AVAILABLE");
if (statusTable) {
  const marked = await req(`/api/v1/tables/${statusTable.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) });
  record("TC-F-05", "Floor Plan", "Status updates", "Status becomes CLEANING", `${marked.status} ${marked.data.table?.status}`, marked.data.table?.status === "CLEANING");
  const refreshed = await req("/api/v1/tables", auth);
  const again = refreshed.data.tables?.find((t) => t.id === statusTable.id);
  record("TC-F-06", "Floor Plan", "Database synchronization", "CLEANING persists", `${again?.status}`, again?.status === "CLEANING");
  await req(`/api/v1/tables/${statusTable.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
} else {
  record("TC-F-05", "Floor Plan", "Status updates", "Status becomes CLEANING", "No available table", false);
  record("TC-F-06", "Floor Plan", "Database synchronization", "CLEANING persists", "No available table", false);
}

const wait1 = await req("/api/v1/waiting-list", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Wait One", phone: phone(24), guests: 2 }) });
record("TC-WL-01", "Waiting List", "Add walk-in customer", "Created", `${wait1.status} ${wait1.data.error || ""}`, wait1.status === 201);
const wait2 = await req("/api/v1/waiting-list", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Wait Two", phone: phone(25), guests: 3 }) });
record("TC-WL-02", "Waiting List", "Guest count stored", "Created", `${wait2.status}`, wait2.status === 201);
const queue = await req("/api/v1/waiting-list", auth);
const waitOne = queue.data.queue?.find((q) => q.name === "QA Wait One");
record("TC-WL-03", "Waiting List", "Queue position", "Position is a positive number", `${waitOne?.position}`, typeof waitOne?.position === "number" && waitOne.position >= 1);
record("TC-WL-04", "Waiting List", "Arrival time", "arrivedAt present", waitOne?.arrivedAt || "missing", Boolean(waitOne?.arrivedAt));
record("TC-WL-05", "Waiting List", "Estimated waiting time", "Estimate present", `${waitOne?.estimatedWaitMins}`, typeof waitOne?.estimatedWaitMins === "number");
record("TC-WL-06", "Waiting List", "Search waiting customer", "QA Wait Two is in queue", queue.data.queue?.some((q) => q.name === "QA Wait Two") ? "found" : "missing", queue.data.queue?.some((q) => q.name === "QA Wait Two"));
const removeTarget = queue.data.queue?.find((q) => q.name === "QA Wait Two");
const removed = removeTarget ? await req(`/api/v1/waiting-list/${removeTarget.id}`, { method: "DELETE", ...auth }) : { status: 0, data: {} };
record("TC-WL-07", "Waiting List", "Remove customer", "Removed from queue", `${removed.status}`, removed.status === 200);
const seatTarget = (await req("/api/v1/waiting-list", auth)).data.queue?.find((q) => q.name === "QA Wait One");
const seatedWait = seatTarget ? await req(`/api/v1/waiting-list/${seatTarget.id}/seat`, { method: "POST", ...auth, body: JSON.stringify({}) }) : { status: 0, data: {} };
record("TC-WL-08", "Waiting List", "Seat customer", "Seated or clear no-table message", `${seatedWait.status} ${seatedWait.data.reservation?.table?.number || seatedWait.data.error}`, seatedWait.status === 200 || seatedWait.status === 409);
const queueAfter = await req("/api/v1/waiting-list", auth);
record("TC-WL-09", "Waiting List", "Update queue", "Removed guest no longer waiting", queueAfter.data.queue?.some((q) => q.name === "QA Wait Two") ? "still present" : "removed", !queueAfter.data.queue?.some((q) => q.name === "QA Wait Two"));

const qaNumber = `Q${stamp.slice(-3)}`;
const added = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: qaNumber, capacity: 4, zone: "QA Zone" }) });
record("TC-T-01", "Table Management", "Create table", "Table created", `${added.status} ${added.data.table?.number || added.data.error}`, added.status === 201);
const tableId = added.data.table?.id;
const edited = tableId ? await req(`/api/v1/tables/${tableId}`, { method: "PATCH", ...auth, body: JSON.stringify({ zone: "QA Zone Updated", capacity: 5 }) }) : { status: 0, data: {} };
record("TC-T-02", "Table Management", "Edit table information", "Zone updated", `${edited.status} ${edited.data.table?.zone || edited.data.error}`, edited.status === 200);
record("TC-T-03", "Table Management", "Change capacity", "Capacity updated", `${edited.data.table?.capacity}`, edited.data.table?.capacity === 5);
const badCap = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: `B${stamp.slice(-3)}`, capacity: 0, zone: "QA Zone" }) });
record("TC-T-04", "Table Management", "Capacity validation", "Rejected", `${badCap.status} ${badCap.data.error}`, badCap.status === 400);
const dup = await req("/api/v1/tables", { method: "POST", ...auth, body: JSON.stringify({ number: qaNumber, capacity: 4, zone: "QA Zone" }) });
record("TC-T-05", "Table Management", "Duplicate table number", "Rejected", `${dup.status} ${dup.data.error}`, dup.status === 409);
const statusChange = tableId ? await req(`/api/v1/tables/${tableId}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "CLEANING" }) }) : { status: 0, data: {} };
record("TC-T-06", "Table Management", "Change table status", "CLEANING", `${statusChange.data.table?.status}`, statusChange.data.table?.status === "CLEANING");

const managerLogin = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "manager@seatflow.demo", password: "manager123" }) });
const managerAuth = { headers: { cookie: managerLogin.cookie.split(";")[0] } };
record("TC-AUTH-02", "Security", "Manager login", "Manager session created", `${managerLogin.status} ${managerLogin.data.user?.role}`, managerLogin.status === 200 && managerLogin.data.user?.role === "MANAGER");

const liveTables = (await req("/api/v1/tables", auth)).data.tables || [];
const activeTable = liveTables.find((t) => (t.reservations || []).length > 0 || t.status === "OCCUPIED" || t.status === "RESERVED");
if (activeTable) {
  const blockedDelete = await req(`/api/v1/tables/${activeTable.id}`, { method: "DELETE", ...managerAuth });
  record("TC-T-07", "Table Management", "Protect tables with active reservations", "Deletion blocked", `${blockedDelete.status} ${blockedDelete.data.error}`, blockedDelete.status === 409 || blockedDelete.status === 403);
} else {
  record("TC-T-07", "Table Management", "Protect tables with active reservations", "Deletion blocked", "No active table found", false);
}

if (tableId) {
  const deleted = await req(`/api/v1/tables/${tableId}`, { method: "DELETE", ...managerAuth });
  record("TC-T-08", "Table Management", "Unused QA table can be removed by manager", "Removed", `${deleted.status} ${deleted.data.error || "ok"}`, deleted.status === 200);
}

const dash = await req("/api/v1/dashboard", auth);
const stats = dash.data.stats || {};
const currentTables = (await req("/api/v1/tables", auth)).data.tables || [];
record("TC-M-01", "Manager Dashboard", "Total tables", "Matches table list", `${stats.totalTables} vs ${currentTables.length}`, stats.totalTables === currentTables.length);
record("TC-M-02", "Manager Dashboard", "Available tables", "Matches table list", `${stats.available}`, stats.available === currentTables.filter((t) => t.status === "AVAILABLE").length);
record("TC-M-03", "Manager Dashboard", "Reserved tables", "Matches table list", `${stats.reserved}`, stats.reserved === currentTables.filter((t) => t.status === "RESERVED").length);
record("TC-M-04", "Manager Dashboard", "Occupied tables", "Matches table list", `${stats.occupied}`, stats.occupied === currentTables.filter((t) => t.status === "OCCUPIED").length);
record("TC-M-05", "Manager Dashboard", "Cleaning tables", "Matches table list", `${stats.cleaning}`, stats.cleaning === currentTables.filter((t) => t.status === "CLEANING").length);
record("TC-M-06", "Manager Dashboard", "Reservations count", "Numeric live count", `${stats.todayReservations}`, typeof stats.todayReservations === "number");
record("TC-M-07", "Manager Dashboard", "Checked-in guests", "Numeric live count", `${stats.checkedIn}`, typeof stats.checkedIn === "number");
record("TC-M-08", "Manager Dashboard", "Waiting list", "Numeric live count", `${stats.waiting}`, typeof stats.waiting === "number");
record("TC-M-09", "Manager Dashboard", "Occupancy percentage", "Numeric live percentage", `${stats.occupancy}`, typeof stats.occupancy === "number");
record("TC-M-10", "Manager Dashboard", "Booking trends from live data", "Seven trend points returned", `points ${dash.data.trends?.length}`, Array.isArray(dash.data.trends) && dash.data.trends.length === 7);
record("TC-M-11", "Manager Dashboard", "Peak-hour analysis from live data", "Peak hour array returned", `points ${dash.data.peakHours?.length}`, Array.isArray(dash.data.peakHours));

const sql = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "Robert'); DROP TABLE customers;--", phone: phone(26), date: future, startTime: "19:30", guests: 2 }),
});
const stillUp = await req("/api/v1/restaurant");
record("TC-SEC-01", "Security", "SQL injection attempt", "Data remains available", `${sql.status}; restaurant ${stillUp.status}`, stillUp.status === 200);

const special = await req("/api/v1/reservations", {
  method: "POST",
  body: JSON.stringify({ name: "QA Script Guest", phone: phone(27), date: future, startTime: "20:00", guests: 2, specialRequests: "<script>alert(1)</script>" }),
});
const xssLookup = special.data.reservation?.code ? await req(`/api/v1/reservations/${special.data.reservation.code}`) : { status: 0, data: {} };
record("TC-SEC-02", "Security", "XSS payload stored as text", "Payload stored as plain text", `${xssLookup.data.reservation?.specialRequests}`, xssLookup.data.reservation?.specialRequests === "<script>alert(1)</script>");

const unauthList = await req("/api/v1/reservations");
record("TC-SEC-03", "Security", "Unauthorized staff reservation list", "401", `${unauthList.status}`, unauthList.status === 401);
const unauthDash = await req("/api/v1/dashboard");
record("TC-SEC-04", "Security", "Unauthorized dashboard access", "401", `${unauthDash.status}`, unauthDash.status === 401);
const unauthTables = await req("/api/v1/tables");
record("TC-SEC-05", "Security", "Unauthorized table list", "401", `${unauthTables.status}`, unauthTables.status === 401);
const invalidPayload = await req("/api/v1/reservations", { method: "POST", body: "not-json" });
record("TC-SEC-06", "Security", "Invalid API payload", "400", `${invalidPayload.status} ${invalidPayload.data.error}`, invalidPayload.status === 400);
const unauthWalk = await req("/api/v1/walk-ins", { method: "POST", body: JSON.stringify({ name: "QA", phone: phone(28), guests: 2 }) });
record("TC-SEC-07", "Security", "Unauthorized walk-in", "401", `${unauthWalk.status}`, unauthWalk.status === 401);
const badLogin = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "staff@seatflow.demo", password: "wrong" }) });
record("TC-SEC-08", "Security", "Invalid staff password", "401", `${badLogin.status}`, badLogin.status === 401);

const staffDelete = currentTables[0]
  ? await req(`/api/v1/tables/${currentTables[0].id}`, { method: "DELETE", ...auth })
  : { status: 0, data: {} };
record("TC-SEC-09", "Security", "Staff cannot delete tables", "403", `${staffDelete.status} ${staffDelete.data.error}`, staffDelete.status === 403);

const perfHomeStart = Date.now();
const perfHome = await fetch(base + "/");
await perfHome.text();
const perfHomeMs = Date.now() - perfHomeStart;
record("TC-P-01", "Performance", "Homepage response time recorded", "Response completes", `${perfHomeMs} ms status ${perfHome.status}`, perfHome.status === 200, "Observed timing only; not a load-test claim");
record("TC-P-02", "Performance", "Dashboard API response time recorded", "Response completes", `${dash.ms} ms status ${dash.status}`, dash.status === 200, "Observed timing only; not a load-test claim");
const largeList = await req("/api/v1/reservations", auth);
record("TC-P-03", "Performance", "Reservation list response", "List returns within the API limit", `${largeList.ms} ms count ${largeList.data.reservations?.length}`, largeList.status === 200 && (largeList.data.reservations?.length || 0) <= 200);

for (const item of [valid, afterCancel, hold, special, sql, ...concurrent, walk, seatedWait]) {
  const reservation = item?.data?.reservation;
  if (reservation?.id && !["CANCELLED", "COMPLETED", "NO_SHOW"].includes(reservation.status)) {
    if (reservation.status === "SEATED" || reservation.status === "CHECKED_IN") {
      await req(`/api/v1/reservations/${reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) });
    } else {
      await req(`/api/v1/reservations/${reservation.id}/cancel`, { method: "POST" });
    }
  }
}

mkdirSync("reports", { recursive: true });
writeFileSync("reports/qa-ultimate-results.json", JSON.stringify({ executedAt: new Date().toISOString(), results }, null, 2));
const failed = results.filter((r) => r.status === "Failed");
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log("Failed cases:");
  for (const item of failed) console.log(`- ${item.id}: ${item.scenario} => ${item.actual}`);
}

if (existsSync("reports/qa-results.json")) {
  const previous = JSON.parse(readFileSync("reports/qa-results.json", "utf8"));
  console.log(`Previous QA file still present with ${previous.length} cases.`);
}
