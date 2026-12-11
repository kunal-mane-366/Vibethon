"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { Notice } from "@/components/Notice";
import { SafeText } from "@/components/SafeText";

type Status = {
  token: string;
  name: string;
  guests: number;
  position: number;
  groupsAhead: number;
  estimatedWaitMins: number;
  estimateLabel: string;
  liveStatus: string;
  notifications: Array<{ event: string; status: string; detail?: string | null }>;
};

export default function QueueStatusPage() {
  const params = useParams<{ token: string }>();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);

  async function load() {
    const response = await fetch(`/api/v1/queue/${params.token}`);
    const data = await response.json().catch(() => ({}));
    if (response.status === 410 || response.status === 404) {
      setExpired(true);
      setStatus(null);
      setError(data.error || "This queue link is no longer active.");
      return false;
    }
    if (!response.ok) {
      setError(data.error || "Queue status could not be loaded.");
      return true;
    }
    setExpired(false);
    setError("");
    setStatus(data.status);
    return true;
  }

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    load()
      .then((keepPolling) => {
        if (keepPolling === false) return;
        timer = setInterval(() => {
          load()
            .then((stillActive) => {
              if (stillActive === false && timer) clearInterval(timer);
            })
            .catch(() => undefined);
        }, 5000);
      })
      .catch(() => setError("Queue status could not be loaded."));
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [params.token]);

  const statusLabel = status?.liveStatus === "TABLE_READY"
    ? "Table ready"
    : status?.liveStatus === "NEXT"
      ? "You are next"
      : "Waiting";

  return (
    <div className="min-h-screen">
      <PublicHeader />
      <div className="mx-auto grid max-w-xl gap-5 px-4 py-10">
        <div className="rounded-3xl bg-white p-6 shadow-card">
          <p className="text-sm uppercase tracking-[0.2em] text-gold-600">Live queue status</p>
          <h1 className="mt-2 font-display text-4xl">{status?.token || "Queue status"}</h1>
          {error && <div className="mt-4"><Notice tone={expired ? "info" : "error"}>{error}</Notice></div>}
          {!status && !error && <p className="mt-4 text-sm text-forest-700">Loading queue status…</p>}
          {status && (
            <div className="mt-5 grid gap-3">
              <p className="text-sm">Guest: <SafeText value={status.name} /> · {status.guests} guests</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-cream-50 p-4">
                  <p className="text-xs uppercase tracking-wide text-forest-700">Position</p>
                  <p className="font-display text-3xl">{status.position}</p>
                </div>
                <div className="rounded-2xl bg-cream-50 p-4">
                  <p className="text-xs uppercase tracking-wide text-forest-700">Groups ahead</p>
                  <p className="font-display text-3xl">{status.groupsAhead}</p>
                </div>
              </div>
              <p className="text-sm">Estimated wait: about {status.estimatedWaitMins} minutes</p>
              <p className="text-sm text-forest-700">{status.estimateLabel}</p>
              <p className="text-sm font-semibold">Status: {statusLabel}</p>
              <div className="grid gap-2">
                {status.notifications.length === 0 && <Notice tone="info">No queue alerts yet. This page updates automatically.</Notice>}
                {status.notifications.map((item) => (
                  <Notice key={`${item.event}-${item.status}`} tone="success">
                    {item.event === "TABLE_READY" ? "Your table is ready." : "You are next in the queue."}
                  </Notice>
                ))}
              </div>
            </div>
          )}
        </div>
        {status && (
          <div className="rounded-3xl bg-white p-6 text-center shadow-card">
            <p className="text-sm font-semibold">Scan to reopen this queue page</p>
            <img
              className="mx-auto mt-4 h-48 w-48"
              src={`/api/v1/queue/${params.token}/qr`}
              alt="QR code for this queue status page"
            />
          </div>
        )}
      </div>
      <PublicFooter />
    </div>
  );
}
