const base = "http://localhost:3000";

async function req(path, options = {}) {
  const response = await fetch(base + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, cookie: response.headers.get("set-cookie") || "" };
}

const login = await req("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email: "staff@seatflow.demo", password: "staff123" }) });
const auth = { headers: { cookie: login.cookie.split(";")[0] } };
const tables = await req("/api/v1/tables", auth);
const cleaning = (tables.data.tables || []).filter((table) => table.status === "CLEANING");
for (const table of cleaning) {
  await req(`/api/v1/tables/${table.id}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
}
const walk = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Regression Walk", phone: "9000003003", guests: 2 }) });
console.log("walk", walk.status, walk.data.reservation?.table?.number, walk.data.reservation?.table?.status, walk.data.error || "");
let statusResult = "not run";
if (walk.data.reservation?.id) {
  const after = await req("/api/v1/tables", auth);
  const seated = after.data.tables.find((table) => table.id === walk.data.reservation.tableId);
  console.log("seated status", seated?.status);
  await req(`/api/v1/reservations/${walk.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) });
  const done = await req("/api/v1/tables", auth);
  const cleaningAgain = done.data.tables.find((table) => table.id === walk.data.reservation.tableId);
  console.log("after complete", cleaningAgain?.status);
  const released = await req(`/api/v1/tables/${walk.data.reservation.tableId}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
  statusResult = released.data.table?.status;
  console.log("released", statusResult);
}
