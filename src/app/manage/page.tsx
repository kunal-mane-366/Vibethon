"use client";

import { FormEvent, useState } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatTimeLabel, todayISO } from "@/lib/time";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Notice } from "@/components/Notice";

type Reservation = {
  id: string;
  code: string;
  date: string;
  startTime: string;
  endTime: string;
  guests: number;
  status: string;
  specialRequests?: string | null;
  customer: { name: string; phone: string; email?: string | null };
  table?: { number: string; capacity: number } | null;
};

export default function ManagePage() {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [guests, setGuests] = useState(2);
  const [confirmCancel, setConfirmCancel] = useState(false);

  async function lookup(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const data = await api<{ reservation: Reservation }>(
        `/api/v1/reservations/lookup?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`,
      );
      setReservation(data.reservation);
      setDate(data.reservation.date);
      setStartTime(data.reservation.startTime);
      setGuests(data.reservation.guests);
    } catch (err) {
      setReservation(null);
      setError(err instanceof Error ? err.message : "Lookup failed.");
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!reservation) return;
    setError("");
    try {
      const data = await api<{ reservation: Reservation }>(`/api/v1/reservations/${reservation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ date, startTime, guests }),
      });
      setReservation(data.reservation);
      setMessage("Reservation updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update reservation.");
    }
  }

  async function cancel() {
    if (!reservation) return;
    setError("");
    try {
      const data = await api<{ reservation: Reservation }>(`/api/v1/reservations/${reservation.id}/cancel`, {
        method: "POST",
      });
      setReservation(data.reservation);
      setMessage("Reservation cancelled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel reservation.");
    }
  }

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto max-w-xl px-4 py-10">
        <form onSubmit={lookup} className="rounded-3xl bg-white p-6 shadow-card">
          <h1 className="font-display text-3xl">Find your booking</h1>
          <div className="mt-4 grid gap-3">
            <input className="rounded-xl border border-cream-300 px-3 py-2" placeholder="Reservation code" value={code} onChange={(e) => setCode(e.target.value)} required />
            <input className="rounded-xl border border-cream-300 px-3 py-2" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <button className="rounded-full bg-forest-800 px-4 py-2 font-semibold text-cream-50">View reservation</button>
          </div>
        </form>

        {reservation && (
          <div className="mt-6 rounded-3xl bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl">{reservation.code}</h2>
              <StatusBadge value={reservation.status} />
            </div>
            <p className="mt-2 text-sm">{reservation.customer.name} · {reservation.guests} guests</p>
            <p className="text-sm">{reservation.date} · {formatTimeLabel(reservation.startTime)} · Table {reservation.table?.number}</p>
            {["PENDING", "CONFIRMED"].includes(reservation.status) && (
              <form onSubmit={save} className="mt-5 grid gap-3">
                <input className="rounded-xl border border-cream-300 px-3 py-2" type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
                <input className="rounded-xl border border-cream-300 px-3 py-2" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                <input className="rounded-xl border border-cream-300 px-3 py-2" type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} />
                <button className="rounded-full bg-gold-400 px-4 py-2 font-semibold text-forest-950">Save changes</button>
                <button type="button" onClick={() => setConfirmCancel(true)} className="rounded-full border border-red-300 px-4 py-2 text-red-700">Cancel reservation</button>
              </form>
            )}
          </div>
        )}
        {message && <div className="mt-4"><Notice tone="success">{message}</Notice></div>}
        {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      </div>
      <PublicFooter />
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this booking?"
        message="The reservation will be cancelled and the table can be offered to another guest."
        confirmLabel="Cancel booking"
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          cancel();
        }}
      />
    </div>
  );
}
