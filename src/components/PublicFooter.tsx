"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Restaurant = {
  name: string;
  address: string;
  phone: string;
  hours: string;
};

export function PublicFooter() {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);

  useEffect(() => {
    api<Restaurant>("/api/v1/restaurant").then(setRestaurant).catch(() => setRestaurant(null));
  }, []);

  return (
    <footer id="contact" className="mt-8 bg-forest-950 text-cream-100">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-3">
        <div>
          <p className="font-display text-2xl">SeatFlow</p>
          <p className="mt-2 text-sm text-cream-200">Smart Reservations. Smarter Seating.</p>
          <p className="mt-4 text-sm text-cream-200">Guest reservations. No customer account is required.</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-gold-300">Explore</p>
          <div className="mt-3 grid gap-2 text-sm">
            <Link href="/" className="hover:text-gold-300">Home</Link>
            <Link href="/#about" className="hover:text-gold-300">About</Link>
            <Link href="/#dining" className="hover:text-gold-300">Dining Experience</Link>
            <Link href="/#how-it-works" className="hover:text-gold-300">How It Works</Link>
            <Link href="/book" className="hover:text-gold-300">Book a Table</Link>
            <Link href="/manage" className="hover:text-gold-300">Manage booking</Link>
            <Link href="/queue" className="hover:text-gold-300">Join queue</Link>
            <Link href="/login" className="hover:text-gold-300">Staff Login</Link>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-gold-300">Restaurant details</p>
          <p className="mt-3 text-sm text-cream-200">Configured demo details for this SeatFlow installation.</p>
          {restaurant ? (
            <div className="mt-3 grid gap-1 text-sm">
              <p>{restaurant.name}</p>
              <p>{restaurant.address}</p>
              <p>{restaurant.phone}</p>
              <p>{restaurant.hours}</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-cream-200">Contact details appear when restaurant settings are available.</p>
          )}
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-cream-200">
        <p suppressHydrationWarning>© {new Date().getFullYear()} SeatFlow. Restaurant photography from Unsplash, used as dining imagery.</p>
      </div>
    </footer>
  );
}
