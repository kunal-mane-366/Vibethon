import { prisma } from "./prisma";
import { DEFAULT_DURATION } from "./constants";
import { waitingQueue as liveWaitingQueue } from "./queue";

export { waitingQueue } from "./queue";

export async function estimateWait(guests: number, position: number) {
  const suitable = await prisma.restaurantTable.findMany({
    where: { capacity: { gte: guests } },
    orderBy: { capacity: "asc" },
  });
  const free = suitable.filter((table) => table.status === "AVAILABLE").length;
  if (free > 0 && position <= free) return 5;
  const busy = suitable.filter((table) => table.status === "OCCUPIED" || table.status === "RESERVED").length;
  const turn = Math.max(1, suitable.length);
  const minutes = Math.round(((position - free) / turn) * (DEFAULT_DURATION * 0.45) + (busy > 0 ? 10 : 0));
  return Math.max(8, Math.min(120, minutes || 12));
}

export async function legacyWaitingQueue() {
  return liveWaitingQueue();
}
