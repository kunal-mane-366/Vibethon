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
  reservations: Array<{
    id: string;
    code: string;
    startTime: string;
    guests: number;
    status: string;
    customer: { name: string };
  }>;
};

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

  async function load() {
    const data = await api<{ tables: Table[] }>("/api/v1/tables");
    setTables(data.tables);
    if (selected) setSelected(data.tables.find((table) => table.id === selected.id) || null);
    const bookings = await api<{ reservations: Array<{ id: string; code: string; customer: { name: string }; guests: number; status: string }> }>(
      `/api/v1/reservations?date=${todayISO()}`,
    );
    setReservations(bookings.reservations.filter((item) => ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(item.status)));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function setStatus(status: string) {
    if (!selected) return;
    setError("");
    try {
      await api(`/api/v1/tables/${selected.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update table.");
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
