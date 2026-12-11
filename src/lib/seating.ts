import { Prisma, ReservationStatus, TableStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { ACTIVE_RESERVATION_STATUSES, DEFAULT_DURATION } from "./constants";
import { addMinutes, overlaps, todayISO, nowTime } from "./time";

type Db = Prisma.TransactionClient | typeof prisma;

export type TableSuggestion = {
  id: string;
  number: string;
  capacity: number;
  zone: string;
  status: TableStatus;
  shape: string;
  reason: string;
  recommended: boolean;
};

function activeStatuses(): ReservationStatus[] {
  return [...ACTIVE_RESERVATION_STATUSES];
}

export async function findOverlaps(
  db: Db,
  tableId: string,
  date: string,
  startTime: string,
  endTime: string,
  excludeReservationId?: string,
) {
  const existing = await db.reservation.findMany({
    where: {
      tableId,
      date,
      status: { in: activeStatuses() },
      ...(excludeReservationId ? { id: { not: excludeReservationId } } : {}),
    },
    select: { id: true, startTime: true, endTime: true, code: true },
  });
  return existing.filter((item) => overlaps(startTime, endTime, item.startTime, item.endTime));
}

export async function recommendTables(options: {
  date: string;
  startTime: string;
  guests: number;
  durationMinutes?: number;
  excludeReservationId?: string;
  forImmediateSeating?: boolean;
  db?: Db;
}) {
  const db = options.db ?? prisma;
  const duration = options.durationMinutes ?? DEFAULT_DURATION;
  const endTime = addMinutes(options.startTime, duration);
  const tables = await db.restaurantTable.findMany({ orderBy: [{ capacity: "asc" }, { number: "asc" }] });

  const suitable: TableSuggestion[] = [];
  const blocked: { number: string; reason: string }[] = [];

  for (const table of tables) {
    if (table.capacity < options.guests) {
      continue;
    }

    if (options.forImmediateSeating) {
      if (table.status === "OCCUPIED") {
        blocked.push({ number: table.number, reason: "occupied" });
        continue;
      }
      if (table.status === "CLEANING") {
        blocked.push({ number: table.number, reason: "cleaning" });
        continue;
      }
    } else if (options.date === todayISO() && table.status === "CLEANING") {
      const cleaningBlocksNow = options.startTime <= addMinutes(nowTime(), 30);
      if (cleaningBlocksNow) {
        blocked.push({ number: table.number, reason: "cleaning" });
        continue;
      }
    }

    if (options.forImmediateSeating && options.date === todayISO() && table.status === "OCCUPIED") {
      blocked.push({ number: table.number, reason: "occupied" });
      continue;
    }

    const conflicts = await findOverlaps(
      db,
      table.id,
      options.date,
      options.startTime,
      endTime,
      options.excludeReservationId,
    );
    if (conflicts.length > 0) {
      blocked.push({ number: table.number, reason: "reserved" });
      continue;
    }

    if (
      options.forImmediateSeating &&
      table.status === "RESERVED" &&
      conflicts.length === 0
    ) {
      // Reserved tables can still be used only if no overlapping booking exists.
    }

    const extra = table.capacity - options.guests;
    suitable.push({
      id: table.id,
      number: table.number,
      capacity: table.capacity,
      zone: table.zone,
      status: table.status,
      shape: table.shape,
      recommended: false,
      reason:
        extra === 0
          ? `Exact fit for ${options.guests} guests.`
          : `Smallest suitable table: seats ${table.capacity} for a party of ${options.guests}.`,
    });
  }

  suitable.sort((a, b) => a.capacity - b.capacity || a.number.localeCompare(b.number));
  if (suitable[0]) {
    suitable[0].recommended = true;
    suitable[0].reason = `Recommended because it is the smallest available table that seats ${options.guests} without wasting a larger table. Capacity ${suitable[0].capacity}.`;
  }

  return {
    endTime,
    durationMinutes: duration,
    recommended: suitable[0] ?? null,
    alternatives: suitable.slice(1),
    available: suitable,
    message:
      suitable.length === 0
        ? `No suitable table is available for ${options.guests} guests at this time. Try another time or join the waiting list.`
        : null,
  };
}

export async function refreshTableStatus(db: Db, tableId: string) {
  const table = await db.restaurantTable.findUnique({ where: { id: tableId } });
  if (!table) return;
  if (table.status === "CLEANING") return;

  const today = todayISO();
  const seated = await db.reservation.findFirst({
    where: { tableId, date: today, status: "SEATED" },
  });
  if (seated) {
    await db.restaurantTable.update({ where: { id: tableId }, data: { status: "OCCUPIED" } });
    return;
  }

  const upcoming = await db.reservation.findFirst({
    where: {
      tableId,
      date: today,
      status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
    },
  });
  await db.restaurantTable.update({
    where: { id: tableId },
    data: { status: upcoming ? "RESERVED" : "AVAILABLE" },
  });
}

export async function lockTable(db: Prisma.TransactionClient, tableId: string) {
  await db.$queryRaw`SELECT id FROM restaurant_tables WHERE id = ${tableId} FOR UPDATE`;
}
