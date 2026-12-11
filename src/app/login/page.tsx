"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("staff@seatflow.demo");
  const [password, setPassword] = useState("staff123");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const data = await api<{ user: { role: string } }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.push(data.user.role === "MANAGER" ? "/manager" : "/staff");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    }
  }

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto max-w-md px-4 py-12">
        <form onSubmit={submit} className="rounded-3xl bg-white p-8 shadow-card">
          <h1 className="font-display text-3xl">Staff sign in</h1>
          <p className="mt-2 text-sm text-forest-700">Demo receptionist: staff@seatflow.demo / staff123</p>
          <p className="text-sm text-forest-700">Demo manager: manager@seatflow.demo / manager123</p>
          <div className="mt-5 grid gap-3">
            <input className="rounded-xl border border-cream-300 px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="rounded-xl border border-cream-300 px-3 py-2" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="rounded-full bg-forest-800 px-4 py-3 font-semibold text-cream-50">Sign in</button>
          </div>
          {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
        </form>
      </div>
      <PublicFooter />
    </div>
  );
}
