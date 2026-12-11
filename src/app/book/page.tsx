"use client";

import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock3, MapPin, Phone, Sparkles, Users } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { Notice } from "@/components/Notice";
import { api } from "@/lib/api";
import { formatTimeLabel, nowTime, todayISO } from "@/lib/time";

type Restaurant = {
  name: string;
  description: string;
  address: string;
  phone: string;
  hours: string;
  timeSlots: string[];
  durationMinutes: number;
  tableCount: number;
  seatCount: number;
};

type Suggestion = {
  id: string;
  number: string;
  capacity: number;
  zone: string;
  reason: string;
  recommended: boolean;
};

type Availability = {
  recommended: Suggestion | null;
  alternatives: Suggestion[];
  available: Suggestion[];
  message: string | null;
  endTime: string;
};

function BookForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const submitting = useRef(false);
  const autoSearched = useRef(false);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const requestedDate = searchParams.get("date") || "";
  const [date, setDate] = useState(requestedDate);
  const [minDate, setMinDate] = useState("");
  const [clock, setClock] = useState("");
  const [time, setTime] = useState(searchParams.get("time") || "19:00");
  const [guests, setGuests] = useState(Number(searchParams.get("guests") || 2));
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [tableId, setTableId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const today = todayISO();
    setMinDate(today);
    setClock(nowTime());
    if (!requestedDate) setDate(today);
  }, [requestedDate]);

  useEffect(() => {
    api<Restaurant>("/api/v1/restaurant").then(setRestaurant).catch((err) => setError(err.message));
  }, []);

  const slots = useMemo(() => restaurant?.timeSlots || [], [restaurant]);

  async function findTables(event?: FormEvent) {
    event?.preventDefault();
    setError("");
    if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
      setError("Guest count must be between 1 and 20.");
      return;
    }
    if (minDate && date < minDate) {
      setError("Please choose today or a future date.");
      return;
    }
    setLoading(true);
    try {
      const data = await api<Availability>(
        `/api/v1/tables/available?date=${date}&time=${time}&guests=${guests}`,
      );
      setAvailability(data);
      setTableId(data.recommended?.id || "");
    } catch (err) {
      setAvailability(null);
      setError(err instanceof Error ? err.message : "Could not check tables.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (autoSearched.current) return;
    if (searchParams.get("search") === "1" && restaurant) {
      autoSearched.current = true;
      void findTables();
    }
  }, [restaurant, searchParams]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || loading) return;
    submitting.current = true;
    setError("");
    setLoading(true);
    try {
      const data = await api<{ reservation: { code: string } }>("/api/v1/reservations", {
        method: "POST",
        body: JSON.stringify({ name, phone, email, date, startTime: time, guests, tableId, specialRequests }),
      });
      router.push(`/confirm/${data.reservation.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm reservation.");
      submitting.current = false;
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <section className="bg-forest-900 text-cream-50">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.2fr_0.8fr] md:items-end md:py-12">
          <div>
            <p className="text-sm uppercase tracking-[0.25em] text-gold-300">Book a table</p>
            <h1 className="mt-3 font-display text-4xl leading-tight md:text-5xl">Reserve as a guest.</h1>
            <p className="mt-4 max-w-xl text-cream-200">{restaurant?.description || "Loading restaurant information…"}</p>
            <p className="mt-3 text-sm text-gold-300">No account or login is required.</p>
          </div>
          <div className="grid gap-3 rounded-3xl border border-white/10 bg-forest-950/50 p-5 text-sm">
            <p className="text-xs uppercase tracking-wide text-gold-300">Configured demo details</p>
            <p className="flex items-center gap-2"><MapPin size={16} className="text-gold-300" /> {restaurant?.address}</p>
            <p className="flex items-center gap-2"><Clock3 size={16} className="text-gold-300" /> {restaurant?.hours}</p>
            <p className="flex items-center gap-2"><Phone size={16} className="text-gold-300" /> {restaurant?.phone}</p>
            <p className="flex items-center gap-2"><Users size={16} className="text-gold-300" /> {restaurant?.tableCount ?? "—"} tables · {restaurant?.seatCount ?? "—"} seats</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[0.9fr_1.1fr]">
        <form onSubmit={findTables} className="rounded-3xl bg-white p-6 shadow-card">
          <h2 className="font-display text-2xl">Choose your visit</h2>
          <p className="mt-1 text-sm text-forest-700">Select a date, time, and party size. SeatFlow recommends the smallest suitable table.</p>
          <div className="mt-5 grid gap-4">
            <label className="grid gap-1 text-sm">Reservation date
              <input className="field" type="date" min={minDate || undefined} value={date} onChange={(e) => setDate(e.target.value)} required suppressHydrationWarning />
            </label>
            <label className="grid gap-1 text-sm">Start time
              <select className="field" value={time} onChange={(e) => setTime(e.target.value)}>
                {slots.map((slot) => {
                  const past = Boolean(minDate && clock && date === minDate && slot < clock);
                  return (
                    <option key={slot} value={slot} disabled={past}>
                      {formatTimeLabel(slot)}{past ? " · Passed" : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Guest count
              <div className="flex items-center gap-2">
                <button type="button" className="rounded-full border border-cream-300 px-3 py-2" onClick={() => setGuests((value) => Math.max(1, value - 1))} aria-label="Fewer guests">−</button>
                <input className="field text-center" type="number" min={1} max={20} value={guests} aria-label="Guest count" onChange={(e) => setGuests(Number(e.target.value))} />
                <button type="button" className="rounded-full border border-cream-300 px-3 py-2" onClick={() => setGuests((value) => Math.min(20, value + 1))} aria-label="More guests">+</button>
              </div>
            </label>
            <button disabled={loading} className="rounded-full bg-forest-800 px-5 py-3 font-semibold text-cream-50">
              {loading ? "Checking tables…" : "View availability"}
            </button>
          </div>
        </form>

        <div className="rounded-3xl bg-white p-6 shadow-card">
          <h2 className="font-display text-2xl">Smart table recommendation</h2>
          {!availability && <p className="mt-3 text-sm text-forest-700">Available tables will appear here after you search.</p>}
          {availability?.message && <div className="mt-3"><Notice tone="info">{availability.message}</Notice></div>}
          {availability?.recommended && (
            <div className="mt-4 rounded-2xl border border-gold-400 bg-cream-50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-gold-600"><Sparkles size={16} /> Recommended table</p>
              <p className="mt-2 font-display text-3xl">{availability.recommended.number}</p>
              <p className="text-sm">Seats {availability.recommended.capacity} · {availability.recommended.zone}</p>
              <p className="mt-2 text-sm text-forest-700">{availability.recommended.reason}</p>
            </div>
          )}
          {availability && availability.available.length > 0 && (
            <div className="mt-4 grid gap-2">
              <p className="text-sm font-semibold">Alternative tables</p>
              {availability.available.map((table) => (
                <button
                  type="button"
                  key={table.id}
                  onClick={() => setTableId(table.id)}
                  className={`rounded-2xl border px-4 py-3 text-left ${tableId === table.id ? "border-forest-800 bg-forest-50" : "border-cream-300"}`}
                >
                  <span className="font-semibold">{table.number}</span> · {table.capacity} seats · {table.zone}
                  {table.recommended ? " · Recommended" : ""}
                </button>
              ))}
            </div>
          )}

          {tableId && (
            <form onSubmit={confirm} className="mt-6 grid gap-3">
              <h3 className="font-display text-xl">Contact details</h3>
              <label className="grid gap-1 text-sm">Customer name
                <input className="field" placeholder="Full name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label className="grid gap-1 text-sm">Phone number
                <input className="field" placeholder="Contact number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </label>
              <label className="grid gap-1 text-sm">Email (optional)
                <input className="field" placeholder="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="grid gap-1 text-sm">Special requests (optional)
                <textarea className="field" placeholder="Allergies, occasion, or seating notes" value={specialRequests} maxLength={240} onChange={(e) => setSpecialRequests(e.target.value)} />
              </label>
              <button disabled={loading} className="rounded-full bg-gold-400 px-5 py-3 font-semibold text-forest-950">
                {loading ? "Confirming…" : "Confirm booking"}
              </button>
            </form>
          )}
          {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center">Loading booking…</div>}>
      <BookForm />
    </Suspense>
  );
}
