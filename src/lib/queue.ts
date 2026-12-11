import { randomBytes } from "crypto";
import { prisma } from "./prisma";
import { DEFAULT_DURATION } from "./constants";

const ESTIMATE_LABEL = "Estimated wait, not a guaranteed time";

export function makeQueueToken() {
  return `Q-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function makeAccessToken() {
  return randomBytes(18).toString("hex");
}

export async function uniqueQueueTokens() {
  for (let i = 0; i < 8; i += 1) {
    const token = makeQueueToken();
    const accessToken = makeAccessToken();
    const exists = await prisma.waitingListEntry.findFirst({
      where: { OR: [{ token }, { accessToken }] },
    });
    if (!exists) return { token, accessToken };
  }
  return { token: `Q-${Date.now().toString(36).toUpperCase()}`, accessToken: makeAccessToken() };
}

export async function ensureQueueIdentity(id: string) {
  const entry = await prisma.waitingListEntry.findUnique({ where: { id } });
  if (!entry) return null;
  if (entry.token && entry.accessToken) return entry;
  const tokens = await uniqueQueueTokens();
  return prisma.waitingListEntry.update({
    where: { id },
    data: {
      token: entry.token || tokens.token,
      accessToken: entry.accessToken || tokens.accessToken,
      linkActive: entry.status === "WAITING",
    },
  });
}

function remainingMinutes(startTime: string, durationMinutes: number) {
  const [hours, minutes] = startTime.split(":").map(Number);
  const started = hours * 60 + minutes;
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  const elapsed = Math.max(0, current - started);
  return Math.max(5, durationMinutes - elapsed);
}

export async function estimateQueueWait(guests: number, groupsAhead: number) {
  const tables = await prisma.restaurantTable.findMany({
    where: { capacity: { gte: guests } },
    orderBy: [{ capacity: "asc" }, { number: "asc" }],
  });
  if (tables.length === 0) return 120;

  const available = tables.filter((table) => table.status === "AVAILABLE").length;
  if (available > groupsAhead) return 5;

  const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
  const seated = await prisma.reservation.findMany({
    where: {
      date: today,
      status: "SEATED",
      tableId: { in: tables.map((table) => table.id) },
    },
    select: { startTime: true, durationMinutes: true, tableId: true },
  });

  const waits = tables.map((table) => {
    if (table.status === "AVAILABLE") return 0;
    if (table.status === "CLEANING") return 10;
    const current = seated.find((item) => item.tableId === table.id);
    if (current) return remainingMinutes(current.startTime, current.durationMinutes || DEFAULT_DURATION);
    if (table.status === "RESERVED") return 20;
    return Math.round(DEFAULT_DURATION * 0.45);
  });
  waits.sort((a, b) => a - b);

  const turnsNeeded = groupsAhead + 1 - available;
  const slot = waits[Math.min(waits.length - 1, Math.max(0, turnsNeeded - 1))] ?? 15;
  const cycles = Math.ceil(turnsNeeded / Math.max(1, tables.length));
  const minutes = Math.max(5, slot + Math.max(0, cycles - 1) * Math.round(DEFAULT_DURATION * 0.5));
  return Math.min(180, minutes);
}

export async function waitingQueue() {
  const entries = await prisma.waitingListEntry.findMany({
    where: { status: "WAITING" },
    orderBy: [{ priority: "desc" }, { arrivedAt: "asc" }],
    include: { notifications: { orderBy: { createdAt: "desc" } } },
  });

  const withPosition = [];
  for (let i = 0; i < entries.length; i += 1) {
    const ready = entries[i].token && entries[i].accessToken ? entries[i] : await ensureQueueIdentity(entries[i].id);
    const entry = ready
      ? { ...entries[i], token: ready.token, accessToken: ready.accessToken, linkActive: ready.linkActive }
      : entries[i];
    const groupsAhead = i;
    const estimatedWaitMins = await estimateQueueWait(entry.guests, groupsAhead);
    if (entry.estimatedWaitMins !== estimatedWaitMins) {
      await prisma.waitingListEntry.update({ where: { id: entry.id }, data: { estimatedWaitMins } });
    }
    const suitableAvailable = await prisma.restaurantTable.count({
      where: { capacity: { gte: entry.guests }, status: "AVAILABLE" },
    });
    withPosition.push({
      ...entry,
      position: i + 1,
      groupsAhead,
      estimatedWaitMins,
      estimateLabel: ESTIMATE_LABEL,
      liveStatus: suitableAvailable > 0 && i === 0 ? "TABLE_READY" : i === 0 ? "NEXT" : "WAITING",
      queueUrl: entry.accessToken ? `/queue/${entry.accessToken}` : null,
    });
  }
  return withPosition;
}

async function deliver(channel: string, phone: string, message: string, consent: boolean, preferred: boolean) {
  if (channel === "WEB") return { status: "SENT", detail: "Shown on the live queue page." };
  if (!consent || !preferred) {
    return { status: "SKIPPED", detail: "Messaging was not requested or consent was not given." };
  }
  const url = channel === "SMS" ? process.env.SMS_PROVIDER_URL : process.env.WHATSAPP_PROVIDER_URL;
  const key = channel === "SMS" ? process.env.SMS_API_KEY : process.env.WHATSAPP_API_KEY;
  if (!url || !key) {
    return { status: "SKIPPED", detail: `${channel} is not configured. Live queue status remains available.` };
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ to: phone, message }),
    });
    return {
      status: response.ok ? "SENT" : "FAILED",
      detail: response.ok ? `${channel} accepted the notification.` : `${channel} provider rejected the notification.`,
    };
  } catch {
    return { status: "FAILED", detail: `${channel} could not be reached. Live queue status remains available.` };
  }
}

async function recordEvent(
  entry: { id: string; phone: string; messagingConsent: boolean; notifySms: boolean; notifyWhatsapp: boolean; token: string | null },
  event: "NEXT" | "TABLE_READY",
  message: string,
) {
  const channels = ["WEB", "SMS", "WHATSAPP"] as const;
  for (const channel of channels) {
    const existing = await prisma.queueNotification.findUnique({
      where: { entryId_event_channel: { entryId: entry.id, event, channel } },
    });
    if (existing) continue;
    const result = await deliver(channel, entry.phone, message, entry.messagingConsent, channel === "SMS" ? entry.notifySms : entry.notifyWhatsapp);
    try {
      await prisma.queueNotification.create({
        data: {
          entryId: entry.id,
          event,
          channel,
          status: result.status,
          detail: result.detail,
        },
      });
    } catch {
      // Unique constraint keeps the same queue event from being stored twice.
    }
  }
}

export async function refreshQueueQuietly() {
  try {
    await refreshQueueNotifications();
  } catch (error) {
    console.error(error);
  }
}

export async function refreshQueueNotifications() {
  const queue = await waitingQueue();
  for (const entry of queue) {
    if (entry.position === 1) {
      await recordEvent(entry, "NEXT", `SeatFlow: ${entry.token} is next in the queue.`);
    }
    if (entry.liveStatus === "TABLE_READY") {
      await recordEvent(entry, "TABLE_READY", `SeatFlow: a table is ready for ${entry.token}.`);
    }
  }
  return waitingQueue();
}

export async function resendQueueNotifications(id: string) {
  const entry = await prisma.waitingListEntry.findUnique({
    where: { id },
    include: { notifications: true },
  });
  if (!entry || entry.status !== "WAITING" || !entry.linkActive) {
    throw new Error("This queue entry is no longer active.");
  }
  const events = entry.notifications.length
    ? [...new Set(entry.notifications.map((item) => item.event))]
    : ["NEXT"];
  for (const event of events) {
    for (const channel of ["WEB", "SMS", "WHATSAPP"]) {
      const message = event === "TABLE_READY"
        ? `SeatFlow: a table is ready for ${entry.token}.`
        : `SeatFlow: ${entry.token} queue update.`;
      const result = await deliver(channel, entry.phone, message, entry.messagingConsent, channel === "SMS" ? entry.notifySms : entry.notifyWhatsapp);
      await prisma.queueNotification.upsert({
        where: { entryId_event_channel: { entryId: entry.id, event, channel } },
        update: {
          status: result.status,
          detail: `Resent. ${result.detail}`,
          resendCount: { increment: 1 },
        },
        create: {
          entryId: entry.id,
          event,
          channel,
          status: result.status,
          detail: result.detail,
        },
      });
    }
  }
  return prisma.queueNotification.findMany({ where: { entryId: id }, orderBy: { createdAt: "asc" } });
}

export async function publicQueueStatus(accessToken: string) {
  const entry = await prisma.waitingListEntry.findUnique({
    where: { accessToken },
    include: { notifications: { where: { channel: "WEB" }, orderBy: { createdAt: "desc" } } },
  });
  if (!entry) return { found: false as const };
  if (!entry.linkActive || entry.status !== "WAITING") {
    return {
      found: true as const,
      active: false as const,
      status: entry.status,
      token: entry.token,
      message: entry.status === "SEATED"
        ? "This queue link has expired because the party was seated."
        : "This queue link has expired because the waiting-list entry was cancelled.",
    };
  }
  const queue = await waitingQueue();
  const current = queue.find((item) => item.id === entry.id);
  if (!current) {
    return {
      found: true as const,
      active: false as const,
      status: entry.status,
      token: entry.token,
      message: "This queue link is no longer active.",
    };
  }
  return {
    found: true as const,
    active: true as const,
    token: current.token,
    name: current.name,
    guests: current.guests,
    position: current.position,
    groupsAhead: current.groupsAhead,
    estimatedWaitMins: current.estimatedWaitMins,
    estimateLabel: current.estimateLabel,
    liveStatus: current.liveStatus,
    notifications: current.notifications.filter((item) => item.channel === "WEB").map((item) => ({
      event: item.event,
      status: item.status,
      detail: item.detail,
      createdAt: item.createdAt,
    })),
  };
}

export { ESTIMATE_LABEL };
