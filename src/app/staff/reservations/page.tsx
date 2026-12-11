"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, Notice } from "@/components/Notice";
import { api } from "@/lib/api";
import { formatTimeLabel, todayISO } from "@/lib/time";

type Reservation = {
  id: string;
  code: string;
  date: string;
  startTime: string;
  guests: number;
  status: string;
  customer: { name: string; phone: string };
  table?: { id: string; number: string } | null;
};

type Table = { id: string; number: string; capacity: number; status: string };

export default function ReservationsPage() {
  const [items, setItems] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [q, setQ] = useState("");
  const [date, setDate] = useState(todayISO());
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [edit, setEdit] = useState<Reservation | null>(null);
  const [pendingCancel, setPendingCancel] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{ id: string; action: string; label: string } | null>(null);
  const [diningDuration, setDiningDuration] = useState(50);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    const data = await api<{ reservations: Reservation[] }>(`/api/v1/reservations?${params}`);
    setItems(data.reservations);
    const tableData = await api<{ tables: Table[] }>("/api/v1/tables");
    setTables(tableData.tables);
    setLoading(false);
  }

  useEffect(() => {
    load().catch((err) => {
      setError(err.message);
      setLoading(false);
    });
  }, [date, status]);

  async function act(id: string, action: string) {
    setError("");
    setMessage("");
    try {
      await api(`/api/v1/reservations/${id}/action`, {
        method: "POST",
        body: JSON.stringify(action === "seat" ? { action, diningDurationMinutes: diningDuration } : { action }),
      });
      setMessage("Reservation status updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function cancel(id: string) {
    setError("");
    try {
      await api(`/api/v1/reservations/${id}/cancel`, { method: "POST" });
      setMessage("Reservation cancelled.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed.");
    }
  }

  async function assign(id: string, tableId: string) {
    setError("");
    try {
      await api(`/api/v1/reservations/${id}/assign`, { method: "POST", body: JSON.stringify({ tableId }) });
      setAssignFor(null);
      setMessage("Table assignment updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment failed.");
    }
  }

  async function saveEdit() {
    if (!edit) return;
    setError("");
    try {
      await api(`/api/v1/reservations/${edit.id}`, {
        method: "PATCH",
        body: JSON.stringify({ date: edit.date, startTime: edit.startTime, guests: edit.guests, name: edit.customer.name, phone: edit.customer.phone }),
      });
      setEdit(null);
      setMessage("Reservation updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update reservation.");
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-4xl">Reservations</h1>
        <p className="text-sm text-forest-700">Search guest bookings by name, phone number, or booking ID.</p>
      </div>
      <div className="flex flex-wrap gap-3 rounded-3xl bg-white p-4 shadow-card">
        <input className="field max-w-xs" placeholder="Search name, phone, or booking ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <input className="field max-w-[180px]" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className="rounded-full border border-cream-300 px-4 py-2 text-sm" onClick={() => setDate("")}>All dates</button>
        <select className="field max-w-[180px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["PENDING", "CONFIRMED", "CHECKED_IN", "SEATED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button onClick={() => load().catch((err) => setError(err.message))} className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50">Search</button>
        <label className="flex items-center gap-2 text-sm">
          Dining minutes
          <select className="field w-24" value={diningDuration} onChange={(e) => setDiningDuration(Number(e.target.value))}>
            <option value={40}>40</option>
            <option value={50}>50</option>
            <option value={60}>60</option>
          </select>
        </label>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      {loading && <Notice tone="info">Loading reservations…</Notice>}
      {!loading && items.length === 0 && <EmptyState title="No reservations found" detail="Try another name, phone number, booking ID, date, or status." />}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-3xl bg-white shadow-card">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-cream-100 text-forest-700">
              <tr>
                {["Time", "Guest", "Party", "Table", "Status", "Actions"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-cream-200 align-top">
                  <td className="px-4 py-3">{item.date}<br />{formatTimeLabel(item.startTime)}<br /><span className="text-xs">{item.code}</span></td>
                  <td className="max-w-[14rem] px-4 py-3"><span className="block truncate" title={item.customer.name}>{item.customer.name}</span><span className="text-xs">{item.customer.phone}</span></td>
                  <td className="px-4 py-3">{item.guests}</td>
                  <td className="px-4 py-3">{item.table?.number || "—"}</td>
                  <td className="px-4 py-3"><StatusBadge value={item.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex max-w-xs flex-wrap gap-1">
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => act(item.id, "check-in")}>Check in</button>
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => act(item.id, "seat")}>Seat</button>
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => setPendingAction({ id: item.id, action: "complete", label: "complete" })}>Complete</button>
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => setPendingAction({ id: item.id, action: "no-show", label: "mark as no-show" })}>No-show</button>
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => setAssignFor(item.id)}>Assign</button>
                      <button className="rounded-full bg-cream-200 px-2 py-1 text-xs" onClick={() => setEdit(item)}>Edit</button>
                      <button className="rounded-full bg-red-50 px-2 py-1 text-xs text-red-700" onClick={() => setPendingCancel(item.id)}>Cancel</button>
                    </div>
                    {assignFor === item.id && (
                      <select className="mt-2 rounded-lg border px-2 py-1 text-xs" defaultValue="" onChange={(e) => e.target.value && assign(item.id, e.target.value)}>
                        <option value="">Choose table</option>
                        {tables.filter((table) => table.capacity >= item.guests).map((table) => (
                          <option key={table.id} value={table.id}>{table.number} · {table.capacity} · {table.status}</option>
                        ))}
                      </select>
                    )}
                    {edit?.id === item.id && (
                      <div className="mt-2 grid gap-2 rounded-xl bg-cream-50 p-2">
                        <input className="field" value={edit.customer.name} onChange={(e) => setEdit({ ...edit, customer: { ...edit.customer, name: e.target.value } })} />
                        <input className="field" type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
                        <input className="field" type="time" value={edit.startTime} onChange={(e) => setEdit({ ...edit, startTime: e.target.value })} />
                        <input className="field" type="number" min={1} max={20} value={edit.guests} onChange={(e) => setEdit({ ...edit, guests: Number(e.target.value) })} />
                        <button className="rounded-full bg-gold-400 px-3 py-1 text-xs font-semibold" onClick={saveEdit}>Save changes</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingCancel)}
        title="Cancel this reservation?"
        message="The table will be released if this booking is holding it."
        confirmLabel="Cancel reservation"
        onCancel={() => setPendingCancel(null)}
        onConfirm={() => {
          if (pendingCancel) cancel(pendingCancel);
          setPendingCancel(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title="Confirm status change"
        message={`Are you sure you want to ${pendingAction?.label || "update"} this reservation?`}
        confirmLabel="Yes, continue"
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (pendingAction) act(pendingAction.id, pendingAction.action);
          setPendingAction(null);
        }}
      />
    </div>
  );
}
