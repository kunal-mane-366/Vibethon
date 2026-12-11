"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  Clock3,
  DoorOpen,
  Search,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { api } from "@/lib/api";
import { formatTimeLabel, nowTime, todayISO } from "@/lib/time";

const FAQS = [
  {
    q: "How do I reserve a table?",
    a: "Choose a date, time, and guest count, review the recommended table, then enter your name and phone number. No customer account is required.",
  },
  {
    q: "Can I modify a reservation?",
    a: "Yes. Open My booking, enter the booking ID and phone number, then update a pending or confirmed reservation when a suitable table is still available.",
  },
  {
    q: "Can I cancel my reservation?",
    a: "Yes. Find the booking with the booking ID and phone number, then cancel it. The table is released for other guests.",
  },
  {
    q: "What happens if no tables are available?",
    a: "SeatFlow shows that no suitable table is free for that time. You can try another time, or restaurant staff can add a walk-in guest to the waiting list.",
  },
  {
    q: "Can I make a walk-in reservation?",
    a: "Walk-in seating is handled by restaurant staff. They can seat a guest immediately when a suitable table is free, or add the guest to the waiting list.",
  },
];

const FEATURES = [
  { title: "Easy reservations", text: "Guests can book a table online without creating an account.", icon: CalendarCheck },
  { title: "Smart seating", text: "SeatFlow recommends the smallest suitable table that is free.", icon: Sparkles },
  { title: "Real-time availability", text: "Availability is checked against current reservations before a booking is confirmed.", icon: Search },
  { title: "Hassle-free check-in", text: "Staff can find a booking by ID or phone and check guests in on arrival.", icon: DoorOpen },
  { title: "Better dining experience", text: "Tables, timing, and party size stay aligned from booking through seating.", icon: UtensilsCrossed },
];

export default function HomePage() {
  const router = useRouter();
  const [slots, setSlots] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [minDate, setMinDate] = useState("");
  const [clock, setClock] = useState("");
  const [time, setTime] = useState("19:00");
  const [guests, setGuests] = useState(2);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    const today = todayISO();
    setMinDate(today);
    setClock(nowTime());
    setDate((current) => current || today);
    api<{ timeSlots: string[] }>("/api/v1/restaurant")
      .then((data) => setSlots(data.timeSlots || []))
      .catch(() => setSlots([]));
  }, []);

  function searchAvailability(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams({
      date,
      time,
      guests: String(guests),
      search: "1",
    });
    router.push(`/book?${params.toString()}`);
  }

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <section className="relative overflow-hidden bg-forest-950 text-cream-50">
        <img
          src="/images/hero.jpg"
          alt="Restaurant dining room with set tables and warm lighting"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-20 md:grid-cols-[1.2fr_0.8fr] md:items-end md:py-28">
          <div>
            <p className="text-sm uppercase tracking-[0.25em] text-gold-300">SeatFlow</p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl leading-tight md:text-6xl">
              Every Great Evening Begins With the Perfect Table.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-cream-100">
              Discover effortless dining. Reserve your table, enjoy seamless seating and let us take care of the experience.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/book" className="rounded-full bg-gold-400 px-5 py-3 font-semibold text-forest-950">
                Book Your Table
              </Link>
              <a href="#dining" className="rounded-full border border-cream-100/40 px-5 py-3 font-semibold text-cream-50">
                Explore Dining
              </a>
            </div>
          </div>
          <p className="rounded-3xl border border-white/10 bg-forest-950/60 p-5 text-sm text-cream-100">
            Guest booking is available without an account. SeatFlow checks live table availability and recommends a table that fits your party.
          </p>
        </div>
      </section>

      <section className="relative z-10 mx-auto -mt-8 max-w-6xl px-4">
        <form onSubmit={searchAvailability} className="grid gap-4 rounded-3xl bg-white p-5 pt-6 shadow-card md:grid-cols-4 md:items-end">
          <label className="grid gap-1 text-sm leading-5">
            Reservation date
            <input className="field" type="date" min={minDate || undefined} value={date} onChange={(e) => setDate(e.target.value)} required suppressHydrationWarning />
          </label>
          <label className="grid gap-1 text-sm leading-5">
            Preferred time
            <select className="field" value={time} onChange={(e) => setTime(e.target.value)}>
              {(slots.length ? slots : ["19:00"]).map((slot) => {
                const past = Boolean(minDate && clock && date === minDate && slot < clock);
                return (
                  <option key={slot} value={slot} disabled={past}>
                    {formatTimeLabel(slot)}{past ? " · Passed" : ""}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="grid gap-1 text-sm leading-5">
            Number of guests
            <input className="field" type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} required />
          </label>
          <button className="rounded-full bg-forest-800 px-5 py-3 font-semibold text-cream-50">Check availability</button>
        </form>
      </section>

      <section id="about" className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-2 md:items-center">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-gold-600">About</p>
          <h2 className="mt-2 font-display text-4xl">A calmer way to reserve and seat every guest.</h2>
          <p className="mt-4 text-forest-700">
            SeatFlow helps a restaurant take reservations and place guests at a table that fits the party. Customers choose a date, time, and guest count. The seating engine then recommends the smallest suitable table that is free for the reservation window.
          </p>
          <p className="mt-3 text-forest-700">
            Staff use the same records to check guests in, manage the floor, seat walk-ins, and keep waiting guests in order. Managers can review occupancy, booking activity, and peak times from live restaurant data.
          </p>
        </div>
        <img src="/images/dining.jpg" alt="Plated restaurant dish served at a dining table" className="h-72 w-full rounded-3xl object-cover shadow-card" />
      </section>

      <section id="dining" className="bg-white/70 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-sm uppercase tracking-[0.2em] text-gold-600">Dining Experience</p>
          <h2 className="mt-2 font-display text-4xl">Seating areas for different evenings.</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              { src: "/images/hero.jpg", title: "Main dining room", text: "A full dining room for everyday reservations and larger parties.", alt: "Main restaurant dining room with tables and chairs" },
              { src: "/images/terrace.jpg", title: "Terrace seating", text: "Open-air tables for guests who prefer a lighter, outdoor setting.", alt: "Outdoor restaurant terrace with tables beside the water" },
              { src: "/images/private.jpg", title: "Private dining", text: "A quieter room for celebrations and smaller hosted gatherings.", alt: "Private dining room with set tables and window light" },
            ].map((item) => (
              <article key={item.title} className="overflow-hidden rounded-3xl bg-white shadow-card">
                <img src={item.src} alt={item.alt} className="h-48 w-full object-cover" />
                <div className="p-5">
                  <h3 className="font-display text-2xl">{item.title}</h3>
                  <p className="mt-2 text-sm text-forest-700">{item.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16">
        <p className="text-sm uppercase tracking-[0.2em] text-gold-600">How It Works</p>
        <h2 className="mt-2 font-display text-4xl">Three steps to a reserved table.</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["1", "Choose your date and time", "Pick when you would like to dine and how many guests are coming."],
            ["2", "Find your perfect table", "SeatFlow shows the recommended table and other suitable options."],
            ["3", "Confirm and enjoy your dining experience", "Enter your contact details, receive a booking ID, and arrive for your reservation."],
          ].map(([step, title, text]) => (
            <article key={step} className="rounded-3xl bg-white p-6 shadow-card">
              <p className="font-display text-3xl text-gold-600">{step}</p>
              <h3 className="mt-3 font-display text-2xl">{title}</h3>
              <p className="mt-2 text-sm text-forest-700">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-forest-900 py-16 text-cream-50">
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-sm uppercase tracking-[0.2em] text-gold-300">Features</p>
          <h2 className="mt-2 font-display text-4xl">Built for reservations and the floor.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="rounded-3xl border border-white/10 bg-forest-950/40 p-5">
                  <Icon size={20} className="text-gold-300" />
                  <h3 className="mt-3 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm text-cream-200">{feature.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <p className="text-sm uppercase tracking-[0.2em] text-gold-600">Demo testimonials</p>
        <h2 className="mt-2 font-display text-4xl">Illustrative guest comments.</h2>
        <p className="mt-3 max-w-2xl text-sm text-forest-700">
          These are labelled demo testimonials for product illustration. They are not genuine customer reviews.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Demo guest A", "Choosing a time and seeing a table recommendation made the booking feel clear."],
            ["Demo guest B", "The confirmation showed the booking ID, table, and time in one place."],
            ["Demo guest C", "Being able to look up a booking later with the ID and phone number was useful."],
          ].map(([name, text]) => (
            <blockquote key={name} className="rounded-3xl bg-white p-6 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-wide text-gold-600">Demo testimonial</p>
              <p className="mt-3 text-forest-800">“{text}”</p>
              <footer className="mt-4 text-sm text-forest-700">{name}</footer>
            </blockquote>
          ))}
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-6xl px-4 pb-8">
        <p className="text-sm uppercase tracking-[0.2em] text-gold-600">FAQ</p>
        <h2 className="mt-2 font-display text-4xl">Questions before you book.</h2>
        <div className="mt-6 grid gap-3">
          {FAQS.map((item, index) => (
            <div key={item.q} className="rounded-2xl bg-white shadow-card">
              <button
                type="button"
                className="flex w-full items-center justify-between px-5 py-4 text-left font-semibold"
                aria-expanded={openFaq === index}
                onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
              >
                {item.q}
                <Clock3 size={16} className="text-gold-600" />
              </button>
              {openFaq === index && <p className="px-5 pb-4 text-sm text-forest-700">{item.a}</p>}
            </div>
          ))}
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
