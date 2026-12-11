"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { Notice } from "@/components/Notice";

export default function QueueJoinPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState(2);
  const [notifySms, setNotifySms] = useState(false);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(false);
  const [messagingConsent, setMessagingConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function join(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/v1/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, guests, notifySms, notifyWhatsapp, messagingConsent }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not join the queue.");
      router.push(data.entry.queueUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join the queue.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto max-w-xl px-4 py-10">
        <form onSubmit={join} className="grid gap-3 rounded-3xl bg-white p-6 shadow-card">
          <h1 className="font-display text-3xl">Join the waiting list</h1>
          <p className="text-sm text-forest-700">No account is required. You will receive a queue token and a live status page.</p>
          <label className="grid gap-1 text-sm">Customer name
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="grid gap-1 text-sm">Phone number
            <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </label>
          <label className="grid gap-1 text-sm">Number of guests
            <input className="field" type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} required />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notifySms} onChange={(e) => setNotifySms(e.target.checked)} /> Send SMS updates if messaging is available</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={notifyWhatsapp} onChange={(e) => setNotifyWhatsapp(e.target.checked)} /> Send WhatsApp updates if messaging is available</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={messagingConsent} onChange={(e) => setMessagingConsent(e.target.checked)} /> I consent to SMS or WhatsApp messages about this queue</label>
          <button disabled={saving} className="rounded-full bg-forest-800 px-4 py-3 font-semibold text-cream-50">{saving ? "Joining…" : "Join queue"}</button>
          {error && <Notice tone="error">{error}</Notice>}
        </form>
      </div>
      <PublicFooter />
    </div>
  );
}
