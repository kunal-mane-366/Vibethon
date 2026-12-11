"use client";

import { FormEvent, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState, Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";
import { api } from "@/lib/api";
import { formatTimeLabel } from "@/lib/time";

type Reservation = {
  id: string;
  code: string;
  date: string;
  startTime: string;
  guests: number;
  status: string;
  source: string;
  specialRequests?: string | null;
  testRecord?: boolean;
  customer: { name: string; phone: string; email?: string | null };
  table?: { number: string } | null;
};

type HistoryResponse = {
  reservations: Reservation[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const SOURCE_LABEL: Record<string, string> = {
  ONLINE: "Online",
  WALK_IN: "Walk-in",
  WAITLIST: "Waiting list",
};

export default function HistoryPage() {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [scope, setScope] = useState("demo");
  const [order, setOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [clearTick, setClearTick] = useState(0);

  async function load(nextPage = page, nextSize = pageSize) {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(nextPage),
      pageSize: String(nextSize),
      scope,
      order,
    });
    if (name) params.set("name", name);
    if (code) params.set("code", code);
    if (phone) params.set("phone", phone);
    if (date) params.set("date", date);
    if (status) params.set("status", status);
    if (source) params.set("source", source);
    const result = await api<HistoryResponse>(`/api/v1/reservations/history?${params}`);
    setData(result);
    setPage(result.page);
    setLoading(false);
  }

  useEffect(() => {
    load(1, pageSize).catch((err) => {
      setError(err.message);
      setLoading(false);
    });
  }, [date, status, source, scope, order, pageSize, clearTick]);

  function search(event: FormEvent) {
    event.preventDefault();
    load(1, pageSize).catch((err) => {
      setError(err.message);
      setLoading(false);
    });
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">Reservation history</h1>
        <p className="text-sm text-forest-700">Search, filter, and review reservation records without loading the full history at once.</p>
      </div>

      <form onSubmit={search} className="grid gap-3 rounded-3xl bg-white p-4 shadow-card md:grid-cols-3 xl:grid-cols-4">
        <label className="grid gap-1 text-sm">Customer name
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Booking ID
          <input className="field" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Phone number
          <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Reservation date
          <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">Status
          <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["PENDING", "CONFIRMED", "CHECKED_IN", "SEATED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((item) => (
              <option key={item} value={item}>{item.replaceAll("_", " ")}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Booking type
          <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All types</option>
            <option value="ONLINE">Online</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="WAITLIST">Waiting list</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Record set
          <select className="field" value={scope} onChange={(e) => { setScope(e.target.value); setPage(1); }}>
            <option value="demo">Demonstration records</option>
            <option value="test">Test records</option>
            <option value="all">All records</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Sort by date
          <select className="field" value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="desc">Newest date first</option>
            <option value="asc">Oldest date first</option>
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50">Search</button>
          <button
            type="button"
            className="rounded-full border border-cream-300 px-4 py-2 text-sm"
            onClick={() => {
              setName("");
              setCode("");
              setPhone("");
              setDate("");
              setStatus("");
              setSource("");
              setScope("demo");
              setPage(1);
              setClearTick((value) => value + 1);
            }}
          >
            Clear
          </button>
        </div>
      </form>

      {error && <Notice tone="error">{error}</Notice>}
      {loading && <Notice tone="info">Loading reservation history…</Notice>}
      {!loading && data?.reservations.length === 0 && (
        <EmptyState title="No matching reservations" detail="Try another name, booking ID, phone number, date, status, or record set." />
      )}

      {data && data.reservations.length > 0 && (
        <div className="overflow-x-auto rounded-3xl bg-white shadow-card">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-cream-100 text-forest-700">
              <tr>
                {["Booking ID", "Customer", "Date", "Time", "Guests", "Table", "Booking Type", "Status", "Actions"].map((heading) => (
                  <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.reservations.map((item) => (
                <tr key={item.id} className="border-t border-cream-200">
                  <td className="whitespace-nowrap px-4 py-3">{item.code}</td>
                  <td className="max-w-[14rem] px-4 py-3">
                    <SafeText value={item.customer.name} truncate />
                    {item.testRecord && <span className="mt-1 block text-xs font-semibold text-gold-600">Test record</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{item.date}</td>
                  <td className="whitespace-nowrap px-4 py-3">{formatTimeLabel(item.startTime)}</td>
                  <td className="px-4 py-3">{item.guests}</td>
                  <td className="px-4 py-3">{item.table?.number || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{SOURCE_LABEL[item.source] || item.source}</td>
                  <td className="px-4 py-3"><StatusBadge value={item.status} /></td>
                  <td className="px-4 py-3">
                    <button className="rounded-full bg-cream-200 px-3 py-1 text-xs font-semibold" onClick={() => setSelected(item)}>View details</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-forest-700">{data ? `${data.total} records` : ""}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            Records per page
            <select
              className="field w-20"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
            </select>
          </label>
          <button
            type="button"
            className="rounded-full border border-cream-300 bg-white px-3 py-2 text-sm"
            disabled={!data || page <= 1}
            onClick={() => load(page - 1, pageSize).catch((err) => setError(err.message))}
          >
            Previous
          </button>
          <span className="text-sm">Page {data?.page || page} of {data?.totalPages || 1}</span>
          <button
            type="button"
            className="rounded-full border border-cream-300 bg-white px-3 py-2 text-sm"
            disabled={!data || page >= (data?.totalPages || 1)}
            onClick={() => load(page + 1, pageSize).catch((err) => setError(err.message))}
          >
            Next
          </button>
        </div>
      </div>

      {selected && (
        <div className="rounded-3xl bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-2xl">Reservation details</h2>
            <button className="rounded-full border border-cream-300 px-3 py-1 text-sm" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="mt-3 grid gap-2 text-sm">
            <p>Booking ID: {selected.code}</p>
            <p className="break-words">Customer: <SafeText value={selected.customer.name} /></p>
            <p>Phone: <SafeText value={selected.customer.phone} /></p>
            <p className="break-words">Email: <SafeText value={selected.customer.email || "Not provided"} /></p>
            <p>{selected.date} · {formatTimeLabel(selected.startTime)} · {selected.guests} guests · Table {selected.table?.number || "Unassigned"}</p>
            <p>Booking type: {SOURCE_LABEL[selected.source] || selected.source}</p>
            <StatusBadge value={selected.status} />
            {selected.specialRequests && <p className="break-words">Special requests: <SafeText value={selected.specialRequests} /></p>}
            {selected.testRecord && <p className="text-gold-600">This record is identified as test or security-test data.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
