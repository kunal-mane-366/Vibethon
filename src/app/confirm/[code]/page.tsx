"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatTimeLabel } from "@/lib/time";

type Reservation = {
  code: string;
  date: string;
  startTime: string;
  endTime: string;
  guests: number;
  status: string;
  specialRequests?: string | null;
  customer: { name: string; phone: string; email?: string | null };
  table?: { number: string; capacity: number; zone: string } | null;
};

export default function ConfirmPage() {
  const params = useParams<{ code: string }>();
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ reservation: Reservation }>(`/api/v1/reservations/${params.code}`)
      .then((data) => setReservation(data.reservation))
      .catch((err) => setError(err.message));
  }, [params.code]);

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="rounded-3xl bg-white p-8 shadow-card">
          <p className="text-sm uppercase tracking-[0.2em] text-gold-600">Booking confirmation</p>
          <h1 className="mt-2 font-display text-4xl">You are reserved.</h1>
          {error && <p className="mt-4 text-red-700">{error}</p>}
          {!reservation && !error && <p className="mt-4 text-sm text-forest-700">Loading your booking…</p>}
          {reservation && (
            <div className="mt-6 grid gap-2 text-sm">
              <p className="font-display text-3xl">{reservation.code}</p>
              <StatusBadge value={reservation.status} />
              <p>{reservation.customer.name}</p>
              <p>{reservation.date} · {formatTimeLabel(reservation.startTime)} – {formatTimeLabel(reservation.endTime)}</p>
              <p>{reservation.guests} guests · Table {reservation.table?.number} ({reservation.table?.capacity} seats)</p>
              {reservation.specialRequests && <p>Requests: {reservation.specialRequests}</p>}
              <p className="mt-3 text-forest-700">Keep this code to view, change, or cancel your booking.</p>
              <Link href="/manage" className="mt-4 inline-flex rounded-full bg-forest-800 px-4 py-2 font-semibold text-cream-50">Manage booking</Link>
              <Link href="/" className="mt-2 inline-flex text-sm font-semibold text-forest-800">Back to home</Link>
            </div>
          )}
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
