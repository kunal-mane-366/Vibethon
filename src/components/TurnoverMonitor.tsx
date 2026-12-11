"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";
import { StatusBadge } from "@/components/StatusBadge";

export type TurnoverRow = {
  id: string | null;
  tableId: string;
  tableNumber: string;
  tableStatus: string;
  tableUpdatedAt: string;
  customerName: string | null;
  guests: number | null;
  seatedAt: string | null;
  expectedReleaseAt: string | null;
  remainingMs: number | null;
  tone: string;
  alerts: string[];
  overdue: boolean;
  soon: boolean;
  diningDurationMinutes: number | null;
  version: number | null;
  reservationId: string | null;
  estimateLabel?: string;
};

type Monitor = {
  serverNow: string;
  defaultDiningMinutes: number;
  tables: TurnoverRow[];
};

const TONE: Record<string, string> = {
  green: "border-emerald-500 bg-emerald-50",
  yellow: "border-amber-400 bg-amber-50",
  red: "border-red-500 bg-red-50",
  overdue: "border-red-800 bg-red-100",
  cleaning: "border-orange-400 bg-orange-50",
};

function formatClock(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatRemaining(remainingMs: number) {
  const overdue = remainingMs < 0;
  const totalSeconds = Math.floor(Math.abs(remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const label = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return overdue ? `Overdue ${label}` : label;
}

function liveTone(remainingMs: number) {
  if (remainingMs < 0) return "overdue";
  if (remainingMs < 5 * 60_000) return "red";
  if (remainingMs <= 15 * 60_000) return "yellow";
  return "green";
}

export function TurnoverMonitor() {
  const [data, setData] = useState<Monitor | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("OCCUPIED");
  const [defaultMinutes, setDefaultMinutes] = useState(50);
  const [receivedAt, setReceivedAt] = useState(Date.now());
  const [nowTick, setNowTick] = useState(Date.now());
  const [extendFor, setExtendFor] = useState<string | null>(null);
  const [extendMinutes, setExtendMinutes] = useState(10);
  const [releaseFor, setReleaseFor] = useState<string | null>(null);
  const [releaseValue, setReleaseValue] = useState("");

  async function load() {
    const next = await api<Monitor>("/api/v1/turnover");
    setData(next);
    setDefaultMinutes(next.defaultDiningMinutes);
    setReceivedAt(Date.now());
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

  const rows = useMemo(() => {
    const list = data?.tables || [];
    const elapsed = nowTick - receivedAt;
    const liveRemaining = (item: TurnoverRow) => (item.remainingMs === null ? null : item.remainingMs - elapsed);
    if (filter === "OVERDUE") return list.filter((item) => {
      const remaining = liveRemaining(item);
      return remaining !== null && remaining < 0;
    });
    if (filter === "SOON") return list.filter((item) => {
      const remaining = liveRemaining(item);
      return remaining !== null && remaining >= 0 && remaining <= 15 * 60_000;
    });
    if (filter === "ALL") return list.filter((item) => item.tableStatus === "OCCUPIED" || item.tableStatus === "CLEANING" || item.reservationId);
    return list.filter((item) => item.tableStatus === filter);
  }, [data, filter, nowTick, receivedAt]);

  async function saveDefault() {
    setError("");
    try {
      const next = await api<Monitor>("/api/v1/turnover", {
        method: "PATCH",
        body: JSON.stringify({ defaultDiningMinutes: Number(defaultMinutes) }),
      });
      setData(next);
      setReceivedAt(Date.now());
      setMessage("Default dining duration saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dining duration.");
    }
  }

  async function extend(row: TurnoverRow) {
    if (!row.id) return;
    setError("");
    try {
      await api(`/api/v1/turnover/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ extendMinutes: Number(extendMinutes), version: row.version }),
      });
      setExtendFor(null);
      setMessage(`Dining time extended for table ${row.tableNumber}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extend dining time.");
    }
  }

  async function changeRelease(row: TurnoverRow) {
    if (!row.id || !releaseValue) return;
    setError("");
    try {
      await api(`/api/v1/turnover/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ expectedReleaseAt: new Date(releaseValue).toISOString(), version: row.version }),
      });
      setReleaseFor(null);
      setMessage(`Expected release time updated for table ${row.tableNumber}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change expected release time.");
    }
  }

  const occupied = (data?.tables || []).filter((item) => item.tableStatus === "OCCUPIED" && item.reservationId);
  const overdueCount = occupied.filter((item) => item.overdue).length;
  const soonCount = occupied.filter((item) => item.soon).length;

  return (
    <section className="rounded-3xl bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Table Turnover Monitor</h2>
          <p className="mt-1 text-sm text-forest-700">Timers are estimates. A table stays occupied until staff mark it cleaning or available.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-cream-100 px-3 py-1">{occupied.length} occupied</span>
          <span className="rounded-full bg-amber-50 px-3 py-1">{soonCount} soon</span>
          <span className="rounded-full bg-red-50 px-3 py-1">{overdueCount} overdue</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Table status
          <select className="field min-w-[180px]" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="OCCUPIED">Occupied</option>
            <option value="SOON">Available soon</option>
            <option value="OVERDUE">Overdue</option>
            <option value="CLEANING">Cleaning</option>
            <option value="AVAILABLE">Available</option>
            <option value="RESERVED">Reserved</option>
            <option value="ALL">All monitored</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Default dining duration
          <input className="field w-28" type="number" min={15} max={240} value={defaultMinutes} onChange={(e) => setDefaultMinutes(Number(e.target.value))} />
        </label>
        <button className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50" onClick={saveDefault}>Save default</button>
        <div className="flex gap-2">
          {[40, 50, 60].map((minutes) => (
            <button key={minutes} className="rounded-full border border-cream-300 px-3 py-2 text-sm" onClick={() => setDefaultMinutes(minutes)}>
              {minutes} min
            </button>
          ))}
        </div>
      </div>

      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      {message && <div className="mt-3"><Notice tone="success">{message}</Notice></div>}

      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.length === 0 && <p className="text-sm text-forest-700">No tables match this filter.</p>}
        {rows.map((row) => {
          const elapsed = nowTick - receivedAt;
          const remainingMs = row.remainingMs === null ? null : row.remainingMs - elapsed;
          const tone = remainingMs === null ? row.tone : liveTone(remainingMs);
          return (
            <article key={`${row.tableId}-${row.id || "none"}`} className={`rounded-2xl border-l-4 p-4 ${TONE[tone] || TONE.green}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-xl">Table {row.tableNumber}{row.customerName ? ` – ` : ""}{row.customerName ? <SafeText value={row.customerName} /> : ""}</p>
                  <p className="text-sm text-forest-700">{row.guests ? `${row.guests} guests` : "No seated party"} · {row.diningDurationMinutes ? `${row.diningDurationMinutes} min dining` : row.tableStatus.toLowerCase()}</p>
                </div>
                <StatusBadge value={row.tableStatus} />
              </div>
              {remainingMs !== null && (
                <>
                  <p className="mt-3 font-display text-3xl">Remaining: {formatRemaining(remainingMs)}</p>
                  <p className="mt-1 text-xs text-forest-700">Seated {formatClock(row.seatedAt)} · Expected release {formatClock(row.expectedReleaseAt)}</p>
                  <p className="mt-1 text-xs text-forest-700">{row.estimateLabel}</p>
                  <div className="mt-2 grid gap-1">
                    {(remainingMs <= 15 * 60_000 && remainingMs > 5 * 60_000) && <p className="text-xs font-semibold">15 minutes before expected release.</p>}
                    {(remainingMs <= 5 * 60_000 && remainingMs > 0) && <p className="text-xs font-semibold">5 minutes before expected release.</p>}
                    {remainingMs <= 0 && <p className="text-xs font-semibold">Expected release time reached.</p>}
                    {remainingMs < 0 && <p className="text-xs font-semibold">Expected dining time exceeded.</p>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="rounded-full bg-white px-3 py-1 text-xs font-semibold" onClick={() => setExtendFor(row.id)}>Extend</button>
                    <button className="rounded-full bg-white px-3 py-1 text-xs font-semibold" onClick={() => { setReleaseFor(row.id); setReleaseValue(""); }}>Change release</button>
                  </div>
                </>
              )}
              {extendFor === row.id && (
                <div className="mt-2 flex gap-2">
                  <input className="field w-20" type="number" min={1} max={180} value={extendMinutes} onChange={(e) => setExtendMinutes(Number(e.target.value))} aria-label="Extension minutes" />
                  <button className="rounded-full bg-forest-800 px-3 py-1 text-xs font-semibold text-cream-50" onClick={() => extend(row)}>Add minutes</button>
                </div>
              )}
              {releaseFor === row.id && (
                <div className="mt-2 grid gap-2">
                  <input className="field" type="datetime-local" value={releaseValue} onChange={(e) => setReleaseValue(e.target.value)} aria-label="Expected release time" />
                  <button className="rounded-full bg-forest-800 px-3 py-1 text-xs font-semibold text-cream-50" onClick={() => changeRelease(row)}>Save release time</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
