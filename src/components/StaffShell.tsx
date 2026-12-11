"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  History,
  LayoutDashboard,
  Map,
  Table2,
  Users,
  LogOut,
  UtensilsCrossed,
} from "lucide-react";
import { api } from "@/lib/api";

type User = { name: string; role: string; email: string };

const LINKS = [
  { href: "/staff", label: "Staff desk", icon: LayoutDashboard },
  { href: "/staff/reservations", label: "Reservations", icon: CalendarDays },
  { href: "/staff/history", label: "History", icon: History },
  { href: "/staff/floor", label: "Floor plan", icon: Map },
  { href: "/staff/waiting", label: "Waiting list", icon: Users },
  { href: "/staff/tables", label: "Tables", icon: Table2 },
  { href: "/manager", label: "Manager", icon: LayoutDashboard },
];

export function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<{ user: User | null }>("/api/v1/auth/me")
      .then((data) => {
        if (!data.user) router.replace("/login");
        else if (pathname.startsWith("/manager") && data.user.role !== "MANAGER") router.replace("/staff");
        else setUser(data.user);
      })
      .catch(() => router.replace("/login"));
  }, [router, pathname]);

  async function logout() {
    await api("/api/v1/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (!user) {
    return <div className="grid min-h-screen place-items-center bg-forest-950 text-cream-100">Opening SeatFlow…</div>;
  }

  return (
    <div className="min-h-screen bg-cream-100 lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="bg-forest-950 text-cream-100 lg:sticky lg:top-0 lg:min-h-screen">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-gold-400 text-forest-950">
            <UtensilsCrossed size={18} />
          </span>
          <div>
            <p className="font-display text-xl">SeatFlow</p>
            <p className="text-xs text-gold-300">{user.role === "MANAGER" ? "Manager" : "Floor staff"}</p>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col">
          {LINKS.filter((link) => link.href !== "/manager" || user.role === "MANAGER").map((link) => {
            const Icon = link.icon;
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${active ? "bg-forest-800 text-gold-300" : "hover:bg-forest-900"}`}
              >
                <Icon size={16} />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="px-5 py-4 text-sm text-cream-200">
          <p>{user.name}</p>
          <button onClick={logout} className="mt-3 inline-flex items-center gap-2 text-gold-300">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 overflow-x-hidden p-4 md:p-6">{children}</main>
    </div>
  );
}
