"use client";

import { FormEvent, useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, Notice } from "@/components/Notice";
import { api } from "@/lib/api";

type Table = {
  id: string;
  number: string;
  capacity: number;
  zone: string;
  status: string;
  updatedAt: string;
  turnover?: { remainingMs: number | null } | null;
};

export default function TablesPage() {
  const [tables, setTables] = useState<Table[]>([]);
  const [number, setNumber] = useState("");
  const [capacity, setCapacity] = useState(4);
  const [zone, setZone] = useState("Main Dining");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [role, setRole] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  async function load() {
    const data = await api<{ tables: Table[] }>("/api/v1/tables");
    setTables(data.tables);
    const me = await api<{ user: { role: string } | null }>("/api/v1/auth/me");
    setRole(me.user?.role || "");
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await api("/api/v1/tables", { method: "POST", body: JSON.stringify({ number, capacity, zone }) });
      setNumber("");
      setMessage("Table added.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add table.");
    }
  }

  async function update(id: string, nextCapacity: number) {
    setError("");
    try {
      await api(`/api/v1/tables/${id}`, { method: "PATCH", body: JSON.stringify({ capacity: nextCapacity }) });
      setMessage("Table capacity saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update table.");
    }
  }

  async function setStatus(id: string, status: string) {
    setError("");
    const current = tables.find((table) => table.id === id);
    try {
      await api(`/api/v1/tables/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, updatedAt: current?.updatedAt, fromStatus: current?.status }),
      });
      setMessage("Table status updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await api(`/api/v1/tables/${id}`, { method: "DELETE" });
      setMessage("Table removed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove table.");
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-4xl">Table management</h1>
        <p className="text-sm text-forest-700">Update capacity and status. Managers can remove a table that has no active reservations.</p>
      </div>
      <form onSubmit={add} className="grid gap-3 rounded-3xl bg-white p-5 shadow-card md:grid-cols-4">
        <input className="field" placeholder="Table number" value={number} onChange={(e) => setNumber(e.target.value)} required />
        <input className="field" type="number" min={1} max={20} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
        <input className="field" placeholder="Zone" value={zone} onChange={(e) => setZone(e.target.value)} />
        <button className="rounded-full bg-forest-800 px-4 py-2 font-semibold text-cream-50">Add table</button>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      {tables.length === 0 && !error && <EmptyState title="No tables yet" detail="Add the first restaurant table to start seating guests." />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tables.map((table) => (
          <div key={table.id} className="rounded-3xl bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl">{table.number}</h2>
              <StatusBadge value={table.status} />
            </div>
            <p className="text-sm">{table.zone} · {table.capacity} seats</p>
            {table.status === "OCCUPIED" && table.turnover?.remainingMs != null && (
              <p className="mt-1 text-sm font-semibold">
                Remaining {Math.max(0, Math.floor(table.turnover.remainingMs / 60000))} min estimate
              </p>
            )}
            <label className="mt-3 grid gap-1 text-sm">Capacity
              <input
                className="field"
                type="number"
                min={1}
                max={20}
                defaultValue={table.capacity}
                onBlur={(e) => update(table.id, Number(e.target.value))}
              />
            </label>
            <label className="mt-3 grid gap-1 text-sm">Status
              <select className="field" value={table.status} onChange={(e) => setStatus(table.id, e.target.value)}>
                <option value="AVAILABLE">Available</option>
                <option value="RESERVED">Reserved</option>
                <option value="OCCUPIED">Occupied</option>
                <option value="CLEANING">Cleaning</option>
              </select>
            </label>
            {role === "MANAGER" && (
              <button type="button" className="mt-3 rounded-full border border-red-200 px-3 py-1 text-sm text-red-700" onClick={() => setPendingDelete(table.id)}>
                Remove table
              </button>
            )}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove this table?"
        message="Tables with active reservations cannot be removed."
        confirmLabel="Remove table"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) remove(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
