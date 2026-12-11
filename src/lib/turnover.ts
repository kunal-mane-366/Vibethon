import { prisma } from "./prisma";
import { displayCustomerName } from "./records";

const DEFAULT_DINING_MINUTES = 50;

export async function getDefaultDiningMinutes() {
  const setting = await prisma.appSetting.findUnique({ where: { key: "diningDurationMinutes" } });
  const value = Number(setting?.value || DEFAULT_DINING_MINUTES);
  if (!Number.isInteger(value) || value < 15 || value > 240) return DEFAULT_DINING_MINUTES;
  return value;
}

export async function setDefaultDiningMinutes(minutes: number) {
  await prisma.appSetting.upsert({
    where: { key: "diningDurationMinutes" },
    update: { value: String(minutes) },
    create: { key: "diningDurationMinutes", value: String(minutes) },
  });
  return minutes;
}

export function validDiningMinutes(value: unknown) {
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 15 && minutes <= 240 ? minutes : null;
}

async function syncReservation(reservationId: string, data: {
  seatedAt?: Date | null;
  expectedReleaseAt?: Date | null;
  actualReleasedAt?: Date | null;
  diningDurationMinutes?: number | null;
}) {
  await prisma.reservation.update({ where: { id: reservationId }, data });
}

export async function startTurnover(reservationId: string, diningDurationMinutes?: number | null) {
  const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!reservation || reservation.status !== "SEATED" || !reservation.tableId) return null;

  const existing = await prisma.tableTurnover.findUnique({ where: { reservationId } });
  if (existing && !existing.actualReleasedAt) {
    if (existing.tableId !== reservation.tableId) {
      return prisma.tableTurnover.update({
        where: { id: existing.id },
        data: { tableId: reservation.tableId },
      });
    }
    return existing;
  }
  if (reservation.seatedAt && reservation.expectedReleaseAt && !reservation.actualReleasedAt) {
    try {
      return await prisma.tableTurnover.upsert({
        where: { reservationId },
        update: {},
        create: {
          reservationId,
          tableId: reservation.tableId,
          seatedAt: reservation.seatedAt,
          expectedReleaseAt: reservation.expectedReleaseAt,
          diningDurationMinutes: reservation.diningDurationMinutes || (await getDefaultDiningMinutes()),
        },
      });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String((error as { code?: string }).code || "") : "";
      if (code !== "P2002") throw error;
      return prisma.tableTurnover.findUnique({ where: { reservationId } });
    }
  }

  const minutes = validDiningMinutes(diningDurationMinutes) ?? reservation.diningDurationMinutes ?? (await getDefaultDiningMinutes());
  const seatedAt = new Date();
  const expectedReleaseAt = new Date(seatedAt.getTime() + minutes * 60_000);
  const turnover = await prisma.tableTurnover.upsert({
    where: { reservationId },
    update: {
      tableId: reservation.tableId,
      seatedAt,
      expectedReleaseAt,
      actualReleasedAt: null,
      diningDurationMinutes: minutes,
      alert15At: null,
      alert5At: null,
      alertReachedAt: null,
      version: { increment: 1 },
    },
    create: {
      reservationId,
      tableId: reservation.tableId,
      seatedAt,
      expectedReleaseAt,
      diningDurationMinutes: minutes,
    },
  });
  await syncReservation(reservationId, {
    seatedAt,
    expectedReleaseAt,
    actualReleasedAt: null,
    diningDurationMinutes: minutes,
  });
  return turnover;
}

export async function releaseTurnover(reservationId: string, releasedAt = new Date()) {
  const existing = await prisma.tableTurnover.findUnique({ where: { reservationId } });
  if (existing && !existing.actualReleasedAt) {
    await prisma.tableTurnover.update({
      where: { id: existing.id },
      data: { actualReleasedAt: releasedAt, version: { increment: 1 } },
    });
  }
  const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (reservation && !reservation.actualReleasedAt && reservation.seatedAt) {
    await syncReservation(reservationId, { actualReleasedAt: releasedAt });
  }
}

export async function releaseTableTurnovers(tableId: string) {
  const seated = await prisma.reservation.findMany({
    where: { tableId, status: "SEATED" },
    select: { id: true },
  });
  for (const item of seated) await releaseTurnover(item.id);
  return seated;
}

function toneFor(remainingMs: number) {
  if (remainingMs < 0) return "overdue";
  if (remainingMs < 5 * 60_000) return "red";
  if (remainingMs <= 15 * 60_000) return "yellow";
  return "green";
}

function alertsFor(remainingMs: number) {
  const alerts: string[] = [];
  if (remainingMs <= 15 * 60_000 && remainingMs > 5 * 60_000) alerts.push("15 minutes before expected release.");
  if (remainingMs <= 5 * 60_000 && remainingMs > 0) alerts.push("5 minutes before expected release.");
  if (remainingMs <= 0) alerts.push("Expected release time reached.");
  if (remainingMs < 0) alerts.push("Expected dining time exceeded.");
  return alerts;
}

export async function backfillOccupiedTurnovers() {
  const seated = await prisma.reservation.findMany({
    where: { status: "SEATED", tableId: { not: null } },
  });
  for (const reservation of seated) {
    const existing = await prisma.tableTurnover.findUnique({ where: { reservationId: reservation.id } });
    if (existing && !existing.actualReleasedAt) continue;
    if (reservation.seatedAt && reservation.expectedReleaseAt && !reservation.actualReleasedAt) {
      await startTurnover(reservation.id);
      continue;
    }
    const minutes = reservation.diningDurationMinutes || (await getDefaultDiningMinutes());
    const seatedAt = reservation.seatedAt || reservation.updatedAt;
    const expectedReleaseAt = reservation.expectedReleaseAt || new Date(seatedAt.getTime() + minutes * 60_000);
    try {
      await prisma.tableTurnover.upsert({
        where: { reservationId: reservation.id },
        update: {},
        create: {
          reservationId: reservation.id,
          tableId: reservation.tableId as string,
          seatedAt,
          expectedReleaseAt,
          diningDurationMinutes: minutes,
        },
      });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String((error as { code?: string }).code || "") : "";
      if (code !== "P2002") throw error;
    }
    await syncReservation(reservation.id, {
      seatedAt,
      expectedReleaseAt,
      diningDurationMinutes: minutes,
    });
  }
}

async function recordAlerts(id: string, remainingMs: number, current: { alert15At: Date | null; alert5At: Date | null; alertReachedAt: Date | null }) {
  const now = new Date();
  const data: { alert15At?: Date; alert5At?: Date; alertReachedAt?: Date } = {};
  if (remainingMs <= 15 * 60_000 && !current.alert15At) data.alert15At = now;
  if (remainingMs <= 5 * 60_000 && !current.alert5At) data.alert5At = now;
  if (remainingMs <= 0 && !current.alertReachedAt) data.alertReachedAt = now;
  if (Object.keys(data).length) {
    await prisma.tableTurnover.update({ where: { id }, data });
  }
}

export async function listTurnovers() {
  await backfillOccupiedTurnovers();
  const serverNow = new Date();
  const tables = await prisma.restaurantTable.findMany({ orderBy: { number: "asc" } });
  const turnovers = await prisma.tableTurnover.findMany({
    where: { actualReleasedAt: null },
    include: { reservation: { include: { customer: true, table: true } } },
  });

  const rows = [];
  for (const table of tables) {
    const active = turnovers.find((item) => item.tableId === table.id && item.reservation.status === "SEATED");
    if (!active && !table) continue;

    if (!active) {
      rows.push({
        id: null,
        tableId: table.id,
        tableNumber: table.number,
        tableStatus: table.status,
        tableUpdatedAt: table.updatedAt,
        customerName: null,
        guests: null,
        seatedAt: null,
        expectedReleaseAt: null,
        remainingMs: null,
        remainingLabel: null,
        tone: table.status === "CLEANING" ? "cleaning" : "green",
        alerts: [],
        overdue: false,
        soon: false,
        diningDurationMinutes: null,
        version: null,
        reservationId: null,
      });
      continue;
    }

    const remainingMs = active.expectedReleaseAt.getTime() - serverNow.getTime();
    await recordAlerts(active.id, remainingMs, active);
    const overdue = remainingMs < 0;
    rows.push({
      id: active.id,
      tableId: table.id,
      tableNumber: table.number,
      tableStatus: table.status,
      tableUpdatedAt: table.updatedAt,
      customerName: displayCustomerName(active.reservation.customer.name, true),
      guests: active.reservation.guests,
      seatedAt: active.seatedAt,
      expectedReleaseAt: active.expectedReleaseAt,
      remainingMs,
      remainingLabel: formatRemaining(remainingMs),
      tone: toneFor(remainingMs),
      alerts: alertsFor(remainingMs),
      overdue,
      soon: remainingMs >= 0 && remainingMs <= 15 * 60_000,
      diningDurationMinutes: active.diningDurationMinutes,
      version: active.version,
      reservationId: active.reservationId,
      estimateLabel: "Estimated release time, not proof that the guest has left.",
    });
  }

  return {
    serverNow: serverNow.toISOString(),
    defaultDiningMinutes: await getDefaultDiningMinutes(),
    tables: rows,
  };
}

export function formatRemaining(remainingMs: number) {
  const overdue = remainingMs < 0;
  const totalSeconds = Math.floor(Math.abs(remainingMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const label = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return overdue ? `Overdue ${label}` : label;
}

export async function updateTurnover(id: string, input: {
  extendMinutes?: number;
  expectedReleaseAt?: string;
  diningDurationMinutes?: number;
  version?: number;
}) {
  const current = await prisma.tableTurnover.findUnique({ where: { id } });
  if (!current || current.actualReleasedAt) {
    throw new Error("This table timer is no longer active.");
  }
  if (input.version !== undefined && Number(input.version) !== current.version) {
    const error = new Error("This table was updated by someone else. Refresh and try again.");
    (error as Error & { status?: number }).status = 409;
    throw error;
  }

  let expectedReleaseAt = current.expectedReleaseAt;
  let diningDurationMinutes = current.diningDurationMinutes;

  if (input.extendMinutes !== undefined) {
    const extra = Number(input.extendMinutes);
    if (!Number.isInteger(extra) || extra < 1 || extra > 180) {
      throw new Error("Extension must be a whole number of minutes between 1 and 180.");
    }
    expectedReleaseAt = new Date(Math.max(Date.now(), expectedReleaseAt.getTime()) + extra * 60_000);
    diningDurationMinutes += extra;
  }

  if (input.diningDurationMinutes !== undefined) {
    const minutes = validDiningMinutes(input.diningDurationMinutes);
    if (!minutes) throw new Error("Dining duration must be between 15 and 240 minutes.");
    diningDurationMinutes = minutes;
    expectedReleaseAt = new Date(current.seatedAt.getTime() + minutes * 60_000);
  }

  if (input.expectedReleaseAt !== undefined) {
    const next = new Date(input.expectedReleaseAt);
    if (Number.isNaN(next.getTime())) throw new Error("Please choose a valid expected release time.");
    expectedReleaseAt = next;
    diningDurationMinutes = Math.max(1, Math.round((expectedReleaseAt.getTime() - current.seatedAt.getTime()) / 60_000));
  }

  const expectedVersion = input.version !== undefined ? Number(input.version) : current.version;
  const result = await prisma.tableTurnover.updateMany({
    where: { id, version: expectedVersion, actualReleasedAt: null },
    data: {
      expectedReleaseAt,
      diningDurationMinutes,
      alert15At: null,
      alert5At: null,
      alertReachedAt: null,
      version: { increment: 1 },
    },
  });
  if (result.count === 0) {
    const error = new Error("This table was updated by someone else. Refresh and try again.");
    (error as Error & { status?: number }).status = 409;
    throw error;
  }
  const updated = await prisma.tableTurnover.findUniqueOrThrow({ where: { id } });
  await syncReservation(current.reservationId, { expectedReleaseAt, diningDurationMinutes });
  return updated;
}
