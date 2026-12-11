"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState, Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";
import { api } from "@/lib/api";
import { formatTimeLabel, todayISO } from "@/lib/time";
import { TurnoverMonitor } from "@/components/TurnoverMonitor";

type ReservationRow = {
  id: string;
  code?: string;
  date: string;
  startTime: string;
  status: string;
  guests: number;
  customer: { name: string };
  table?: { number: string } | null;
};

type Dash = {
  stats: Record<string, number>;
  todayReservations: ReservationRow[];
  upcoming: ReservationRow[];
  activity: Array<{ id: string; action: string; detail: string; createdAt: string }>;
  history: Array<{ id: string; code: string; date: string; status: string; customer: { name: string } }>;
  statusCounts: Record<string, number>;
  trends?: Array<{ date: string; count: number }>;
  peakHours?: Array<{ hour: string; count: number }>;
  waitingPreview?: Array<{ id: string; name: string; guests: number; arrivedAt: string }>;
};

export default function ManagerPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<Dash>("/api/v1/dashboard")
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const chart = Object.entries(data?.statusCounts || {}).map(([name, value]) => ({ name: name.replaceAll("_", " "), value }));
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
          <h1 className="font-display text-3xl md:text-4xl">Manager overview</h1>
          <p className="text-sm text-forest-700">{todayLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/staff/reservations" className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50">Reservations</Link>
          <Link href="/staff/floor" className="rounded-full border border-cream-300 bg-white px-4 py-2 text-sm font-semibold">Floor plan</Link>
          <Link href="/staff/history" className="rounded-full border border-cream-300 bg-white px-4 py-2 text-sm font-semibold">View Full History</Link>
        </div>
      </div>
      {loading && <Notice tone="info">Loading manager overview…</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Total tables", data?.stats.totalTables],
          ["Available", data?.stats.available],
          ["Reserved", data?.stats.reserved],
          ["Occupied", data?.stats.occupied],
          ["Cleaning", data?.stats.cleaning],
          ["Today’s bookings", data?.stats.todayReservations],
          ["Checked in", data?.stats.checkedIn],
          ["Waiting list", data?.stats.waiting],
          ["Occupancy", data ? `${data.stats.occupancy}%` : "—"],
          ["Total reservations", data?.stats.totalReservations],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border-l-4 border-gold-400 bg-white px-4 py-3 shadow-card">
            <p className="text-xs uppercase tracking-wide text-forest-700">{label}</p>
            <p className="mt-1 font-display text-2xl">{loading ? "…" : value ?? "—"}</p>
          </div>
        ))}
      </div>

      <TurnoverMonitor />

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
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
                </p>
                <p className="truncate text-xs text-forest-700">{item.guests} guests · Table {item.table?.number || "Unassigned"}</p>
              </div>
              <StatusBadge value={item.status} />
            </div>
          ))}
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-card">
          <h2 className="font-display text-2xl">Table occupancy</h2>
          <p className="mt-1 text-sm text-forest-700">{data ? `${data.stats.occupancy}% of seats are currently occupied.` : "Loading occupancy…"}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {[
              ["Available", data?.stats.available],
              ["Reserved", data?.stats.reserved],
              ["Occupied", data?.stats.occupied],
              ["Cleaning", data?.stats.cleaning],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl bg-cream-50 px-3 py-3">
                <p className="text-xs uppercase tracking-wide text-forest-700">{label}</p>
                <p className="mt-1 font-display text-2xl">{value ?? "—"}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 h-36">
            {chart.length === 0 ? (
              <p className="text-sm text-forest-700">No status activity for today yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#1f4a3a" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-3xl bg-white p-5 shadow-card">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Upcoming reservations</h2>
          <Link href="/staff/reservations" className="text-sm font-semibold text-gold-600">View All</Link>
        </div>
        {data && data.upcoming.length === 0 && (
          <EmptyState title="No upcoming reservations" detail="Confirmed bookings for later today or future dates will appear here." />
        )}
        {data?.upcoming.map((item) => (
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
          {data?.activity.map((item) => (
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

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <h2 className="font-display text-2xl">Booking trends</h2>
          <p className="mt-1 text-sm text-forest-700">Reservations recorded for the last seven days.</p>
          <div className="mt-3 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.trends || []}>
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} width={28} />
                <Tooltip />
                <Bar dataKey="count" fill="#c9a45c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-3xl bg-white p-5 shadow-card">
          <h2 className="font-display text-2xl">Peak-hour analysis</h2>
          <p className="mt-1 text-sm text-forest-700">Start times from reservations in the last seven days.</p>
          {(data?.peakHours || []).length === 0 && <p className="mt-3 text-sm">No reservation times to analyse yet.</p>}
          <div className="mt-3 h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.peakHours || []}>
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} width={28} />
                <Tooltip />
                <Bar dataKey="count" fill="#1f4a3a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
