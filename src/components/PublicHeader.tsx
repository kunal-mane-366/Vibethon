"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, UtensilsCrossed, X } from "lucide-react";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/#about", label: "About" },
  { href: "/#dining", label: "Dining Experience" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#contact", label: "Contact" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-forest-900/10 bg-forest-950 text-cream-100">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <Link href="/" className="flex items-center gap-3" onClick={() => setOpen(false)}>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-gold-400 text-forest-950">
            <UtensilsCrossed size={18} />
          </span>
          <span>
            <span className="block font-display text-xl leading-none">SeatFlow</span>
            <span className="text-xs text-gold-300">Smart Reservations. Smarter Seating.</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-4 text-sm lg:flex" aria-label="Primary">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-gold-300">
              {link.label}
            </Link>
          ))}
          <Link href="/manage" className="hover:text-gold-300">My booking</Link>
          <Link href="/queue" className="hover:text-gold-300">Join queue</Link>
          <Link href="/login" className="hover:text-gold-300">Staff Login</Link>
          <Link href="/book" className="rounded-full bg-gold-400 px-4 py-2 font-semibold text-forest-950">
            Book a Table
          </Link>
        </nav>
        <button
          type="button"
          className="rounded-full border border-white/15 p-2 lg:hidden"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <nav className="grid gap-2 border-t border-white/10 px-4 py-4 text-sm lg:hidden" aria-label="Mobile">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="py-1 hover:text-gold-300" onClick={() => setOpen(false)}>
              {link.label}
            </Link>
          ))}
          <Link href="/manage" className="py-1 hover:text-gold-300" onClick={() => setOpen(false)}>My booking</Link>
          <Link href="/queue" className="py-1 hover:text-gold-300" onClick={() => setOpen(false)}>Join queue</Link>
          <Link href="/login" className="py-1 hover:text-gold-300" onClick={() => setOpen(false)}>Staff Login</Link>
          <Link href="/book" className="mt-1 inline-flex w-fit rounded-full bg-gold-400 px-4 py-2 font-semibold text-forest-950" onClick={() => setOpen(false)}>
            Book a Table
          </Link>
        </nav>
      )}
    </header>
  );
}
