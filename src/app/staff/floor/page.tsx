"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatTimeLabel, todayISO } from "@/lib/time";
import { Notice } from "@/components/Notice";

type Table = {
  id: string;
  number: string;
  capacity: number;
  status: string;
  zone: string;
  updatedAt: string;
  turnover?: {
    id: string;
    remainingMs: number | null;
    expectedReleaseAt: string | null;
    version: number | null;
    tone: string;
  } | null;
  reservations: Array<{
    id: string;
    code: string;
    startTime: string;
    guests: number;
    status: string;
    customer: { name: string };
  }>;
};

function remainingLabel(remainingMs: number) {
  const overdue = remainingMs < 0;
  const totalSeconds = Math.floor(Math.abs(remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const label = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return overdue ? `Overdue ${label}` : label;
}

function countdownClass(remainingMs: number) {
  if (remainingMs < 0) return "text-red-800";
  if (remainingMs < 5 * 60_000) return "text-red-700";
  if (remainingMs <= 15 * 60_000) return "text-amber-700";
  return "text-emerald-800";
}

const COLORS: Record<string, string> = {
  AVAILABLE: "border-emerald-500 bg-emerald-50",
  RESERVED: "border-blue-500 bg-blue-50",
  OCCUPIED: "border-red-500 bg-red-50",
  CLEANING: "border-orange-500 bg-orange-50",
};

export default function FloorPage() {
  const [tables, setTables] = useState<Table[]>([]);
  const [selected, setSelected] = useState<Table | null>(null);
  const [error, setError] = useState("");
  const [reservations, setReservations] = useState<Array<{ id: string; code: string; customer: { name: string }; guests: number }>>([]);
  const [receivedAt, setReceivedAt] = useState(Date.now());
  const [nowTick, setNowTick] = useState(Date.now());
  const [releaseValue, setReleaseValue] = useState("");

  async function load() {
    const data = await api<{ tables: Table[] }>("/api/v1/tables");
    setTables(data.tables);
    setReceivedAt(Date.now());
    if (selected) setSelected(data.tables.find((table) => table.id === selected.id) || null);
    const bookings = await api<{ reservations: Array<{ id: string; code: string; customer: { name: string }; guests: number; status: string }> }>(
      `/api/v1/reservations?date=${todayISO()}`,
    );
    setReservations(bookings.reservations.filter((item) => ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(item.status)));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    const poll = setInterval(() => {
      load().catch(() => undefined);
    }, 8000);
    const tick = setInterval(() => setNowTick(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, []);

  async function setStatus(status: string) {
    if (!selected) return;
    setError("");
    try {
      await api(`/api/v1/tables/${selected.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, updatedAt: selected.updatedAt, fromStatus: selected.status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update table.");
    }
  }

  async function adjustRelease() {
    if (!selected?.turnover?.id || !releaseValue) return;
    setError("");
    try {
      await api(`/api/v1/turnover/${selected.turnover.id}`, {
        method: "PATCH",
        body: JSON.stringify({ expectedReleaseAt: new Date(releaseValue).toISOString(), version: selected.turnover.version }),
      });
      setReleaseValue("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not adjust expected release time.");
    }
  }

  async function assign(reservationId: string) {
    if (!selected) return;
    setError("");
    try {
      await api(`/api/v1/reservations/${reservationId}/assign`, { method: "POST", body: JSON.stringify({ tableId: selected.id }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign table.");
    }
  }

  const zones = Array.from(new Set(tables.map((table) => table.zone)));

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-4xl">Floor plan</h1>
        <p className="text-sm text-forest-700">Green available · Blue reserved · Red occupied · Orange cleaning</p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {tables.length === 0 && !error && <Notice tone="info">Loading floor plan…</Notice>}
      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <div className="floor-grid rounded-3xl bg-white p-5 shadow-card">
          {zones.map((zone) => (
            <div key={zone} className="mb-6">
              <h2 className="mb-3 font-display text-xl">{zone}</h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {tables.filter((table) => table.zone === zone).map((table) => (
                  <button
                    key={table.id}
                    onClick={() => setSelected(table)}
                    className={`rounded-2xl border-2 p-4 text-left ${COLORS[table.status]} ${selected?.id === table.id ? "ring-2 ring-gold-400" : ""}`}
                  >
                    <p className="font-display text-2xl">{table.number}</p>
                    <p className="text-xs">{table.capacity} seats</p>
                    <div className="mt-2"><StatusBadge value={table.status} /></div>
                    {table.reservations[0] && <p className="mt-2 text-xs">{table.reservations[0].customer.name}</p>}
                    {table.status === "OCCUPIED" && table.turnover?.remainingMs != null && (
                      <p className={`mt-1 text-xs font-semibold ${countdownClass(table.turnover.remainingMs - (nowTick - receivedAt))}`}>
                        {remainingLabel(table.turnover.remainingMs - (nowTick - receivedAt))}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-card">
          {!selected && <p className="text-sm">Select a table to view details.</p>}
          {selected && (
            <div className="grid gap-3">
              <h2 className="font-display text-3xl">{selected.number}</h2>
              <p>{selected.capacity} seats · {selected.zone}</p>
              <StatusBadge value={selected.status} />
              <div>
                <p className="text-sm font-semibold">Current reservations</p>
                {selected.reservations.length === 0 && <p className="text-sm text-forest-700">No active booking on this table today.</p>}
                {selected.reservations.map((item) => (
                  <p key={item.id} className="text-sm">{formatTimeLabel(item.startTime)} · {item.customer.name} · {item.guests} · {item.status}</p>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-full bg-emerald-100 px-3 py-1 text-sm" onClick={() => setStatus("AVAILABLE")}>Mark available</button>
                <button className="rounded-full bg-orange-100 px-3 py-1 text-sm" onClick={() => setStatus("CLEANING")}>Mark cleaning</button>
                <button className="rounded-full bg-blue-100 px-3 py-1 text-sm" onClick={() => setStatus("RESERVED")}>Mark reserved</button>
                <button className="rounded-full bg-red-100 px-3 py-1 text-sm" onClick={() => setStatus("OCCUPIED")}>Mark occupied</button>
              </div>
              {selected.status === "CLEANING" && (
                <button className="rounded-full bg-forest-800 px-3 py-2 text-sm text-cream-50" onClick={() => setStatus("AVAILABLE")}>Release after cleaning</button>
              )}
              {selected.status === "OCCUPIED" && selected.turnover?.remainingMs != null && (
                <div className="grid gap-2">
                  <p className={`text-sm font-semibold ${countdownClass(selected.turnover.remainingMs - (nowTick - receivedAt))}`}>
                    Remaining {remainingLabel(selected.turnover.remainingMs - (nowTick - receivedAt))}
                  </p>
                  <p className="text-xs text-forest-700">Estimated release time, not proof that the guest has left.</p>
                  <input className="field" type="datetime-local" value={releaseValue} onChange={(e) => setReleaseValue(e.target.value)} aria-label="Expected release time" />
                  <button className="rounded-full border px-3 py-1 text-sm" onClick={adjustRelease}>Adjust expected release</button>
                </div>
              )}
              <div>
                <p className="text-sm font-semibold">Assign a reservation</p>
                <select className="mt-2 w-full rounded-xl border px-3 py-2 text-sm" defaultValue="" onChange={(e) => e.target.value && assign(e.target.value)}>
                  <option value="">Choose reservation</option>
                  {reservations.map((item) => (
                    <option key={item.id} value={item.id}>{item.code} · {item.customer.name} · {item.guests}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
