"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";

type Notification = {
  id: string;
  event: string;
  channel: string;
  status: string;
  detail?: string | null;
  resendCount: number;
};

type Entry = {
  id: string;
  name: string;
  phone: string;
  guests: number;
  position: number;
  groupsAhead: number;
  estimatedWaitMins: number;
  estimateLabel: string;
  arrivedAt: string;
  token?: string | null;
  accessToken?: string | null;
  queueUrl?: string | null;
  priority: number;
  liveStatus?: string;
  notifications?: Notification[];
};

export default function WaitingPage() {
  const [queue, setQueue] = useState<Entry[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState(2);
  const [notifySms, setNotifySms] = useState(false);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(false);
  const [messagingConsent, setMessagingConsent] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    const data = await api<{ queue: Entry[] }>("/api/v1/waiting-list");
    setQueue(data.queue);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    const timer = setInterval(() => {
      load().catch(() => undefined);
    }, 8000);
    return () => clearInterval(timer);
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (saving) return;
    setSaving(true);
    try {
      const result = await api<{ entry: Entry }>("/api/v1/waiting-list", {
        method: "POST",
        body: JSON.stringify({ name, phone, guests, notifySms, notifyWhatsapp, messagingConsent }),
      });
      setName("");
      setPhone("");
      setMessage(`Guest added. Queue token ${result.entry.token || ""}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add guest.");
    } finally {
      setSaving(false);
    }
  }

  async function seat(id: string) {
    setError("");
    try {
      await api(`/api/v1/waiting-list/${id}/seat`, { method: "POST", body: JSON.stringify({}) });
      setMessage("Guest seated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not seat guest.");
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await api(`/api/v1/waiting-list/${id}`, { method: "DELETE" });
      setMessage("Guest removed from the waiting list.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove guest.");
    }
  }

  async function changePriority(id: string, priority: number) {
    setError("");
    try {
      await api(`/api/v1/waiting-list/${id}/priority`, { method: "PATCH", body: JSON.stringify({ priority }) });
      setMessage("Queue priority updated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change priority.");
    }
  }

  async function resend(id: string) {
    setError("");
    try {
      await api(`/api/v1/waiting-list/${id}/notify`, { method: "POST", body: JSON.stringify({}) });
      setMessage("Notification resent.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend notification.");
    }
  }

  const visible = queue.filter((entry) => `${entry.name} ${entry.phone} ${entry.token || ""}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-4xl">Waiting list</h1>
        <p className="text-sm text-forest-700">{queue.length} guest{queue.length === 1 ? "" : "s"} waiting. Estimated times are not guaranteed.</p>
      </div>
      <input className="field max-w-sm" placeholder="Search waiting guest by name, phone, or token" value={query} onChange={(e) => setQuery(e.target.value)} />
      <form onSubmit={add} className="grid gap-3 rounded-3xl bg-white p-5 shadow-card">
        <div className="grid gap-3 md:grid-cols-4">
          <input className="rounded-xl border border-cream-300 px-3 py-2" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="rounded-xl border border-cream-300 px-3 py-2" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <input className="rounded-xl border border-cream-300 px-3 py-2" type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} aria-label="Number of guests" />
          <button disabled={saving} className="rounded-full bg-forest-800 px-4 py-2 font-semibold text-cream-50">{saving ? "Adding…" : "Add to queue"}</button>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={notifySms} onChange={(e) => setNotifySms(e.target.checked)} /> SMS updates</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={notifyWhatsapp} onChange={(e) => setNotifyWhatsapp(e.target.checked)} /> WhatsApp updates</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={messagingConsent} onChange={(e) => setMessagingConsent(e.target.checked)} /> Guest consented to messaging</label>
        </div>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      <div className="grid gap-3">
        {queue.length === 0 && <EmptyState title="The waiting list is empty" detail="Add a guest when every suitable table is taken." />}
        {visible.length === 0 && queue.length > 0 && (
          <EmptyState title="No matching guest" detail="Try another name, phone number, or token." />
        )}
        {visible.map((entry) => (
          <div key={entry.id} className="grid gap-3 rounded-3xl bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-2xl">#{entry.position} · <SafeText value={entry.name} /></p>
                <p className="text-sm">{entry.token} · {entry.guests} guests · {entry.phone}</p>
                <p className="text-sm text-forest-700">{entry.groupsAhead} group{entry.groupsAhead === 1 ? "" : "s"} ahead · {entry.liveStatus?.replaceAll("_", " ")}</p>
                <p className="text-sm text-forest-700">Arrived {new Date(entry.arrivedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
                <p className="text-sm text-forest-700">About {entry.estimatedWaitMins} minutes · {entry.estimateLabel}</p>
                {entry.queueUrl && <a className="text-sm font-semibold text-gold-600" href={entry.queueUrl} target="_blank" rel="noreferrer">Open customer queue page</a>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="rounded-full bg-gold-400 px-4 py-2 text-sm font-semibold" onClick={() => seat(entry.id)}>Seat</button>
                <button className="rounded-full border px-4 py-2 text-sm" onClick={() => changePriority(entry.id, Math.min(20, entry.priority + 1))}>Raise priority</button>
                <button className="rounded-full border px-4 py-2 text-sm" onClick={() => changePriority(entry.id, Math.max(0, entry.priority - 1))}>Lower priority</button>
                <button className="rounded-full border px-4 py-2 text-sm" onClick={() => resend(entry.id)}>Resend notification</button>
                <button className="rounded-full border px-4 py-2 text-sm" onClick={() => setPendingRemove(entry.id)}>Remove</button>
              </div>
            </div>
            <div className="grid gap-1 text-xs text-forest-700">
              {(entry.notifications || []).length === 0 && <p>No notifications recorded yet.</p>}
              {(entry.notifications || []).map((item) => (
                <p key={item.id}>{item.event.replaceAll("_", " ")} · {item.channel} · {item.status}{item.resendCount ? ` · resent ${item.resendCount}` : ""} · {item.detail}</p>
              ))}
            </div>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(pendingRemove)}
        title="Remove this guest?"
        message="The guest will leave the waiting list and queue positions will update."
        confirmLabel="Remove guest"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) remove(pendingRemove);
          setPendingRemove(null);
        }}
      />
    </div>
  );
}
