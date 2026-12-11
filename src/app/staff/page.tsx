"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatTimeLabel, todayISO } from "@/lib/time";
import { EmptyState, Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";

type ReservationRow = {
  id: string;
  code: string;
  date: string;
  startTime: string;
  guests: number;
  status: string;
  testRecord?: boolean;
  customer: { name: string; phone: string };
  table?: { number: string } | null;
};

type Dash = {
  stats: Record<string, number>;
  todayReservations: ReservationRow[];
  upcoming: ReservationRow[];
  activity: Array<{ id: string; action: string; detail: string }>;
  waitingPreview?: Array<{ id: string; name: string; guests: number; arrivedAt: string }>;
};

export default function StaffDashboard() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState(2);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const submitting = useRef(false);

  async function load() {
    const next = await api<Dash>("/api/v1/dashboard");
    setData(next);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  async function addWalkIn(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    try {
      const result = await api<{ reservation: { table?: { number: string }; customer: { name: string } } }>("/api/v1/walk-ins", {
        method: "POST",
        body: JSON.stringify({ name, phone, guests }),
      });
      setMessage(`${result.reservation.customer.name} seated at table ${result.reservation.table?.number}.`);
      setName("");
      setPhone("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Walk-in could not be seated.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  const stats = data?.stats;
  const todayLabel = new Date(`${todayISO()}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl md:text-4xl">Today on the floor</h1>
          <p className="text-sm text-forest-700">{todayLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/staff/reservations" className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50">Reservations</Link>
          <Link href="/staff/floor" className="rounded-full border border-cream-300 bg-white px-4 py-2 text-sm font-semibold">Floor plan</Link>
          <Link href="/staff/waiting" className="rounded-full border border-cream-300 bg-white px-4 py-2 text-sm font-semibold">Waiting list</Link>
          <Link href="/staff/history" className="rounded-full border border-cream-300 bg-white px-4 py-2 text-sm font-semibold">View Full History</Link>
        </div>
      </div>
      {loading && <Notice tone="info">Loading today’s floor…</Notice>}
      {error && !message && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Available", stats?.available],
          ["Reserved", stats?.reserved],
          ["Occupied", stats?.occupied],
          ["Cleaning", stats?.cleaning],
          ["Today’s bookings", stats?.todayReservations],
          ["Checked in", stats?.checkedIn],
          ["Waiting", stats?.waiting],
          ["Occupancy", stats ? `${stats.occupancy}%` : "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border-l-4 border-gold-400 bg-white px-4 py-3 shadow-card">
            <p className="text-xs uppercase tracking-wide text-forest-700">{label}</p>
            <p className="mt-1 font-display text-2xl">{loading ? "…" : value ?? "—"}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Today’s reservations</h2>
            <Link href="/staff/reservations" className="text-sm font-semibold text-gold-600">View All</Link>
          </div>
          {data?.todayReservations.length === 0 && <EmptyState title="No reservations today" detail="New bookings and walk-ins will appear here." />}
          {data?.todayReservations.slice(0, 6).map((item) => (
            <div key={item.id} className="dash-row">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" title={item.customer.name}>
                  {formatTimeLabel(item.startTime)} · <SafeText value={item.customer.name} />
                  {item.testRecord ? <span className="ml-2 text-xs font-semibold text-gold-600">Test record</span> : null}
                </p>
                <p className="truncate text-xs text-forest-700">{item.guests} guests · Table {item.table?.number || "Unassigned"}</p>
              </div>
              <StatusBadge value={item.status} />
            </div>
          ))}
        </section>

        <div className="grid gap-4">
          <section className="rounded-3xl bg-white p-5 shadow-card">
            <h2 className="font-display text-2xl">Table occupancy</h2>
            <p className="mt-1 text-sm text-forest-700">{stats ? `${stats.occupancy}% of seats are occupied.` : "Loading occupancy…"}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {[
                ["Available", stats?.available],
                ["Reserved", stats?.reserved],
                ["Occupied", stats?.occupied],
                ["Cleaning", stats?.cleaning],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-2xl bg-cream-50 px-3 py-2">
                  <p className="text-xs uppercase tracking-wide text-forest-700">{label}</p>
                  <p className="font-display text-2xl">{value ?? "—"}</p>
                </div>
              ))}
            </div>
          </section>
          <form onSubmit={addWalkIn} className="rounded-3xl bg-forest-900 p-5 text-cream-50 shadow-card">
            <h2 className="font-display text-2xl">Walk-in guest</h2>
            <p className="mt-1 text-sm text-cream-200">SeatFlow assigns the smallest free table that fits.</p>
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1 text-sm">Name
                <input className="rounded-xl px-3 py-2 text-forest-900" value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label className="grid gap-1 text-sm">Phone
                <input className="rounded-xl px-3 py-2 text-forest-900" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </label>
              <label className="grid gap-1 text-sm">Guests
                <input className="rounded-xl px-3 py-2 text-forest-900" type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} />
              </label>
              <button disabled={saving} className="rounded-full bg-gold-400 px-4 py-2 font-semibold text-forest-950">{saving ? "Seating…" : "Seat walk-in"}</button>
            </div>
            {message && <p className="mt-3 text-sm text-gold-300">{message}</p>}
            {error && <p className="mt-3 text-sm text-red-200">{error}</p>}
          </form>
        </div>
      </div>

      <section className="rounded-3xl bg-white p-5 shadow-card">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Upcoming reservations</h2>
          <Link href="/staff/reservations" className="text-sm font-semibold text-gold-600">View All</Link>
        </div>
        {data && data.upcoming.length === 0 && (
          <EmptyState title="No upcoming reservations" detail="Confirmed bookings for later today or future dates will appear here." />
        )}
        {data?.upcoming.slice(0, 5).map((item) => (
          <div key={item.id} className="dash-row">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" title={item.customer.name}>
                {item.date} · {formatTimeLabel(item.startTime)} · <SafeText value={item.customer.name} />
              </p>
              <p className="text-xs text-forest-700">{item.guests} guests · Table {item.table?.number || "Unassigned"}</p>
            </div>
            <StatusBadge value={item.status} />
          </div>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Recent activity</h2>
            <Link href="/staff/history" className="text-sm font-semibold text-gold-600">View Full History</Link>
          </div>
          {data?.activity.length === 0 && <p className="text-sm">No recent activity.</p>}
          {data?.activity.slice(0, 6).map((item) => (
            <div key={item.id} className="dash-row">
              <p className="min-w-0 truncate text-sm" title={`${item.action} · ${item.detail}`}>
                <span className="font-semibold">{item.action.replaceAll("_", " ")}</span> · <SafeText value={item.detail} />
              </p>
            </div>
          ))}
        </section>
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Waiting list summary</h2>
            <Link href="/staff/waiting" className="text-sm font-semibold text-gold-600">View All</Link>
          </div>
          {data?.waitingPreview?.length === 0 && <EmptyState title="Waiting list is clear" detail="Walk-in guests waiting for a table will appear here." />}
          {data?.waitingPreview?.map((item, index) => (
            <div key={item.id} className="dash-row">
              <p className="min-w-0 truncate text-sm" title={item.name}>
                #{index + 1} · <SafeText value={item.name} /> · {item.guests} guests
              </p>
              <span className="text-xs text-forest-700">{new Date(item.arrivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
