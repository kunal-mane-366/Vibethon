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
const walk = await req("/api/v1/walk-ins", { method: "POST", ...auth, body: JSON.stringify({ name: "QA Status Response", phone: "9000003006", guests: 2 }) });
console.log(walk.status, walk.data.reservation?.table?.number, walk.data.reservation?.table?.status, walk.data.error || "");
if (walk.data.reservation?.id) {
  await req(`/api/v1/reservations/${walk.data.reservation.id}/action`, { method: "POST", ...auth, body: JSON.stringify({ action: "complete" }) });
  await req(`/api/v1/tables/${walk.data.reservation.tableId}/status`, { method: "PATCH", ...auth, body: JSON.stringify({ status: "AVAILABLE" }) });
}
