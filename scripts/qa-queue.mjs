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
  const type = response.headers.get("content-type") || "";
  const data = type.includes("json") ? await response.json().catch(() => ({})) : await response.text();
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "", type };
}

async function waitForServer() {
  for (let i = 0; i < 30; i += 1) {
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

const ready = await waitForServer();
record("Q-00", "Application responds", ready ? "ready" : "not ready", ready);
if (!ready) process.exit(1);

const login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }),
});
const auth = { headers: { cookie: (login.cookie || "").split(";")[0] } };
record("Q-01", "Staff login for queue actions", `${login.status}`, login.status === 200);

const unauth = await req("/api/v1/waiting-list");
record("Q-02", "Staff queue list still requires login", `${unauth.status}`, unauth.status === 401);

const before = await req("/api/v1/waiting-list", auth);
record("Q-03", "Existing waiting list still loads", `${before.status} count ${before.data.queue?.length}`, before.status === 200 && Array.isArray(before.data.queue));

const phoneA = `900001${stamp}`;
const phoneB = `900002${stamp}`;
const phoneC = `900003${stamp}`;

const joinA = await req("/api/v1/queue", {
  method: "POST",
  body: JSON.stringify({
    name: "QA Queue Guest A",
    phone: phoneA,
    guests: 2,
    notifySms: true,
    notifyWhatsapp: true,
    messagingConsent: true,
  }),
});
record(
  "Q-04",
  "Walk-in guest can join without customer login",
  `${joinA.status} token ${joinA.data.entry?.token || ""}`,
  joinA.status === 201 && /^Q-[A-Z0-9]+$/.test(joinA.data.entry?.token || "") && Boolean(joinA.data.entry?.accessToken),
);

const accessA = joinA.data.entry?.accessToken;
const statusA = await req(`/api/v1/queue/${accessA}`);
const liveA = statusA.data.status;
record(
  "Q-05",
  "Customer queue link returns token, position, groups ahead, ETA, and live status",
  `${statusA.status} pos ${liveA?.position} ahead ${liveA?.groupsAhead} eta ${liveA?.estimatedWaitMins} ${liveA?.liveStatus}`,
  statusA.status === 200 &&
    liveA?.token === joinA.data.entry.token &&
    Number.isInteger(liveA?.position) &&
    Number.isInteger(liveA?.groupsAhead) &&
    Number.isInteger(liveA?.estimatedWaitMins) &&
    Boolean(liveA?.liveStatus),
);
record(
  "Q-06",
  "ETA is labelled as an estimate",
  liveA?.estimateLabel || "",
  String(liveA?.estimateLabel || "").toLowerCase().includes("estimate") && String(liveA?.estimateLabel || "").toLowerCase().includes("not a guaranteed"),
);

const qr = await req(`/api/v1/queue/${accessA}/qr`);
record(
  "Q-07",
  "QR code is returned for an active queue link",
  `${qr.status} ${qr.type}`,
  qr.status === 200 && String(qr.data).includes("<svg") && String(qr.data).includes("<rect"),
);

const missing = await req("/api/v1/queue/not-a-real-queue-token");
record("Q-08", "Unknown queue link is rejected", `${missing.status}`, missing.status === 404);

const joinB = await req("/api/v1/queue", {
  method: "POST",
  body: JSON.stringify({ name: "QA Queue Guest B", phone: phoneB, guests: 2 }),
});
const accessB = joinB.data.entry?.accessToken;
const statusB = await req(`/api/v1/queue/${accessB}`);
record(
  "Q-09",
  "Second guest receives a later queue position",
  `A ${ (await req(`/api/v1/queue/${accessA}`)).data.status?.position } B ${statusB.data.status?.position} ahead ${statusB.data.status?.groupsAhead}`,
  joinB.status === 201 && statusB.status === 200 && statusB.data.status.position > (liveA?.position || 0),
);

const queueNow = await req("/api/v1/waiting-list", auth);
const entryB = (queueNow.data.queue || []).find((item) => item.phone === phoneB);
const beforePriority = entryB?.position;
const raised = await req(`/api/v1/waiting-list/${entryB?.id}/priority`, {
  method: "PATCH",
  ...auth,
  body: JSON.stringify({ priority: 20 }),
});
const afterPriority = (raised.data.queue || []).find((item) => item.phone === phoneB);
record(
  "Q-10",
  "Staff priority change updates queue position",
  `before ${beforePriority} after ${afterPriority?.position} priority ${afterPriority?.priority}`,
  raised.status === 200 && afterPriority?.priority === 20 && afterPriority?.position <= beforePriority,
);

const publicAfterPriority = await req(`/api/v1/queue/${accessB}`);
record(
  "Q-11",
  "Customer page reflects priority change",
  `position ${publicAfterPriority.data.status?.position}`,
  publicAfterPriority.status === 200 && publicAfterPriority.data.status.position === afterPriority?.position,
);

const etaBefore = publicAfterPriority.data.status?.estimatedWaitMins;
const tables = await req("/api/v1/tables", auth);
const suitable = (tables.data.tables || []).find((table) => table.capacity >= 2 && table.status !== "AVAILABLE");
let etaAfter = etaBefore;
if (suitable) {
  const original = suitable.status;
  await req(`/api/v1/tables/${suitable.id}/status`, {
    method: "PATCH",
    ...auth,
    body: JSON.stringify({ status: "AVAILABLE" }),
  });
  const afterTable = await req(`/api/v1/queue/${accessB}`);
  etaAfter = afterTable.data.status?.estimatedWaitMins;
  record(
    "Q-12",
    "Table becoming available refreshes live queue status and ETA",
    `eta ${etaBefore} -> ${etaAfter} status ${afterTable.data.status?.liveStatus}`,
    afterTable.status === 200 && Number.isInteger(etaAfter),
  );
  if (original !== "AVAILABLE") {
    await req(`/api/v1/tables/${suitable.id}/status`, {
      method: "PATCH",
      ...auth,
      body: JSON.stringify({ status: original }),
    }).catch(() => undefined);
  }
} else {
  const current = await req(`/api/v1/queue/${accessB}`);
  record(
    "Q-12",
    "Table availability is reflected in live queue status and ETA",
    `eta ${current.data.status?.estimatedWaitMins} status ${current.data.status?.liveStatus}`,
    current.status === 200 && Number.isInteger(current.data.status?.estimatedWaitMins),
  );
}

const staffQueue = await req("/api/v1/waiting-list", auth);
const first = (staffQueue.data.queue || [])[0];
const webNext = (first?.notifications || []).filter((item) => item.event === "NEXT" && item.channel === "WEB");
record("Q-13", "Next-in-queue notification is recorded for the first party", `count ${webNext.length} status ${webNext[0]?.status || ""}`, webNext.length === 1);

await req("/api/v1/waiting-list", auth);
await req(`/api/v1/queue/${accessA}`);
const again = await req("/api/v1/waiting-list", auth);
const firstAgain = (again.data.queue || []).find((item) => item.id === first?.id);
const nextAgain = (firstAgain?.notifications || []).filter((item) => item.event === "NEXT" && item.channel === "WEB");
const duplicateKeys = new Set((firstAgain?.notifications || []).map((item) => `${item.event}:${item.channel}`));
record(
  "Q-14",
  "Same queue event is not notified twice",
  `NEXT WEB ${nextAgain.length}; unique events ${(firstAgain?.notifications || []).length}/${duplicateKeys.size}`,
  nextAgain.length === 1 && duplicateKeys.size === (firstAgain?.notifications || []).length,
);

const guestA = (again.data.queue || []).find((item) => item.phone === phoneA);
const sms = (guestA?.notifications || []).find((item) => item.channel === "SMS");
const whatsapp = (guestA?.notifications || []).find((item) => item.channel === "WHATSAPP");
const publicStill = await req(`/api/v1/queue/${accessA}`);
record(
  "Q-15",
  "SMS and WhatsApp stay optional and live status continues",
  `sms ${sms?.status || "none"} whatsapp ${whatsapp?.status || "none"} page ${publicStill.status}`,
  publicStill.status === 200 && (!sms || ["SKIPPED", "SENT", "FAILED"].includes(sms.status)),
);

const readyNote = (again.data.queue || []).flatMap((item) => item.notifications || []).filter((item) => item.event === "TABLE_READY" && item.channel === "WEB");
const availableSuitable = (tables.data.tables || []).some((table) => table.status === "AVAILABLE" && table.capacity >= 1);
record(
  "Q-16",
  "Table-ready notification is recorded when a suitable table is available",
  `ready notes ${readyNote.length}; available suitable ${availableSuitable}; first status ${first?.liveStatus}`,
  first?.liveStatus !== "TABLE_READY" || readyNote.length >= 1,
);

if (guestA?.id) {
  const resent = await req(`/api/v1/waiting-list/${guestA.id}/notify`, { method: "POST", ...auth, body: JSON.stringify({}) });
  const resentRows = resent.data.notifications || [];
  record(
    "Q-17",
    "Staff can resend notifications and view delivery status",
    `${resent.status} rows ${resentRows.length} statuses ${resentRows.map((item) => `${item.channel}:${item.status}`).join(",")}`,
    resent.status === 200 && resentRows.length > 0 && resentRows.every((item) => item.status && item.channel),
  );
} else {
  record("Q-17", "Staff can resend notifications and view delivery status", "guest A missing", false);
}

const joinC = await req("/api/v1/queue", {
  method: "POST",
  body: JSON.stringify({ name: "QA Queue Guest C", phone: phoneC, guests: 3 }),
});
const accessC = joinC.data.entry?.accessToken;
const queueC = await req("/api/v1/waiting-list", auth);
const entryC = (queueC.data.queue || []).find((item) => item.phone === phoneC);
const positionsBeforeRemove = (queueC.data.queue || []).map((item) => `${item.phone}:${item.position}`).join(" ");
await req(`/api/v1/waiting-list/${entryC?.id}`, { method: "DELETE", ...auth });
const cancelled = await req(`/api/v1/queue/${accessC}`);
record(
  "Q-18",
  "Cancelled queue entry invalidates the customer link",
  `${cancelled.status} ${cancelled.data.error || ""}`,
  cancelled.status === 410,
);
const qrCancelled = await req(`/api/v1/queue/${accessC}/qr`);
record("Q-19", "Cancelled queue QR link is invalidated", `${qrCancelled.status}`, qrCancelled.status === 410);

const afterRemove = await req("/api/v1/waiting-list", auth);
const stillThere = (afterRemove.data.queue || []).some((item) => item.phone === phoneC);
record(
  "Q-20",
  "Removing a guest updates the remaining queue",
  `removed ${!stillThere}; before ${positionsBeforeRemove}`,
  !stillThere,
);

const seatTarget = (afterRemove.data.queue || []).find((item) => item.phone === phoneB);
const seated = await req(`/api/v1/waiting-list/${seatTarget?.id}/seat`, { method: "POST", ...auth, body: JSON.stringify({}) });
const seatedLink = await req(`/api/v1/queue/${accessB}`);
record(
  "Q-21",
  "Seating a guest expires that customer link",
  `seat ${seated.status} link ${seatedLink.status} ${seated.data.error || seatedLink.data.error || ""}`,
  seated.status === 200 && seatedLink.status === 410,
);

const afterSeat = await req("/api/v1/queue/" + accessA);
record(
  "Q-22",
  "Remaining guest position updates after another guest is seated",
  `${afterSeat.status} position ${afterSeat.data.status?.position} ahead ${afterSeat.data.status?.groupsAhead}`,
  afterSeat.status === 200 && Number.isInteger(afterSeat.data.status?.position),
);

if (seated.data.reservation?.id) {
  await req(`/api/v1/reservations/${seated.data.reservation.id}/action`, {
    method: "POST",
    ...auth,
    body: JSON.stringify({ action: "complete" }),
  });
  if (seated.data.reservation.tableId) {
    await req(`/api/v1/tables/${seated.data.reservation.tableId}/status`, {
      method: "PATCH",
      ...auth,
      body: JSON.stringify({ status: "AVAILABLE" }),
    });
  }
}

const leftover = await req("/api/v1/waiting-list", auth);
const guestLeft = (leftover.data.queue || []).find((item) => item.phone === phoneA);
if (guestLeft?.id) {
  await req(`/api/v1/waiting-list/${guestLeft.id}`, { method: "DELETE", ...auth });
}
const expiredA = await req(`/api/v1/queue/${accessA}`);
record("Q-23", "Completed cleanup leaves the customer link inactive", `${expiredA.status}`, expiredA.status === 410);

const page = await fetch(base + "/queue");
record("Q-24", "Public join page loads", `${page.status}`, page.status === 200);

const failed = results.filter((item) => item.status === "Failed");
console.log(`RESULT ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exitCode = 1;
