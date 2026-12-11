import { Prisma, ReservationStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { DEFAULT_DURATION } from "./constants";
import { addMinutes, isPastSlot, isValidDate, isValidTime } from "./time";
import { isValidEmail, isValidGuests, isValidName, isValidPhone, makeReservationCode } from "./validation";
import { findOverlaps, lockTable, recommendTables, refreshTableStatus } from "./seating";
import { logActivity } from "./activity";
import { startTurnover } from "./turnover";

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function isConflictError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: string }).code || "") : "";
  const message = error instanceof Error ? error.message : String(error);
  if (code === "P2034") return true;
  return message.includes("40001") || message.includes("could not serialize");
}

type CreateInput = {
  name?: string;
  phone?: string;
  email?: string;
  date?: string;
  startTime?: string;
  guests?: number;
  tableId?: string;
  specialRequests?: string;
  durationMinutes?: number;
  diningDurationMinutes?: number;
  source?: string;
  status?: ReservationStatus;
  allowPast?: boolean;
  immediate?: boolean;
};

async function uniqueCode(tx: Prisma.TransactionClient) {
  for (let i = 0; i < 8; i += 1) {
    const code = makeReservationCode();
    const exists = await tx.reservation.findUnique({ where: { code } });
    if (!exists) return code;
  }
  return `SF-${Date.now().toString(36).toUpperCase()}`;
}

export async function createReservation(input: CreateInput) {
  const name = String(input.name || "").trim();
  const phone = String(input.phone || "").trim();
  const email = String(input.email || "").trim();
  const date = String(input.date || "");
  const startTime = String(input.startTime || "");
  const guests = Number(input.guests);
  const duration = Number(input.durationMinutes || DEFAULT_DURATION);
  const specialRequests = input.specialRequests ? String(input.specialRequests).trim() : null;

  if (!name) throw new AppError("Customer name is required.");
  if (name.length > 80) throw new AppError("Customer name must be 80 characters or fewer.");
  if (!isValidName(name)) throw new AppError("Customer name must be between 2 and 80 characters.");
  if (!isValidPhone(phone)) throw new AppError("Please enter a valid phone number.");
  if (email && !isValidEmail(email)) throw new AppError("Please enter a valid email address.");
  if (!isValidDate(date)) throw new AppError("Please choose a valid reservation date.");
  if (!isValidTime(startTime)) throw new AppError("Please choose a valid reservation time.");
  if (!isValidGuests(guests)) throw new AppError("Guest count must be between 1 and 20.");
  if (!Number.isInteger(duration) || duration < 30 || duration > 240) {
    throw new AppError("Reservation duration must be between 30 and 240 minutes.");
  }
  if (!input.allowPast && !input.immediate && isPastSlot(date, startTime)) {
    throw new AppError("Reservations cannot be made for a past date or time.");
  }

  const endTime = addMinutes(startTime, duration);

  const created = await prisma.$transaction(
    async (tx) => {
      let tableId = input.tableId || "";
      if (!tableId) {
        const suggestion = await recommendTables({
          date,
          startTime,
          guests,
          durationMinutes: duration,
          forImmediateSeating: Boolean(input.immediate),
          db: tx,
        });
        if (!suggestion.recommended) {
          throw new AppError(suggestion.message || "No suitable table is available.", 409);
        }
        tableId = suggestion.recommended.id;
      }

      await lockTable(tx, tableId);
      const table = await tx.restaurantTable.findUnique({ where: { id: tableId } });
      if (!table) throw new AppError("Selected table was not found.", 404);
      if (table.capacity < guests) {
        throw new AppError(`Table ${table.number} seats ${table.capacity} and cannot take ${guests} guests.`);
      }
      if (input.immediate && (table.status === "OCCUPIED" || table.status === "CLEANING")) {
        throw new AppError(`Table ${table.number} is ${table.status.toLowerCase()} and cannot be assigned.`, 409);
      }
      if (!input.immediate && date && table.status === "CLEANING" && input.immediate) {
        throw new AppError(`Table ${table.number} is being cleaned and cannot be assigned.`, 409);
      }

      const conflicts = await findOverlaps(tx, tableId, date, startTime, endTime);
      if (conflicts.length > 0) {
        throw new AppError(
          `Table ${table.number} is already reserved for an overlapping time. Please choose another table or time.`,
          409,
        );
      }

      let customer = await tx.customer.findFirst({ where: { phone } });
      if (customer) {
        customer = await tx.customer.update({
          where: { id: customer.id },
          data: { name, email: email || customer.email },
        });
      } else {
        customer = await tx.customer.create({ data: { name, phone, email: email || null } });
      }

      const status = input.status || (input.immediate ? "SEATED" : "CONFIRMED");
      const reservation = await tx.reservation.create({
        data: {
          code: await uniqueCode(tx),
          customerId: customer.id,
          tableId,
          date,
          startTime,
          endTime,
          durationMinutes: duration,
          guests,
          specialRequests,
          status,
          source: input.source || "ONLINE",
        },
        include: { customer: true, table: true },
      });

      await refreshTableStatus(tx, tableId);
      if (status === "SEATED") {
        await tx.restaurantTable.update({ where: { id: tableId }, data: { status: "OCCUPIED" } });
      }

      return tx.reservation.findUniqueOrThrow({
        where: { id: reservation.id },
        include: { customer: true, table: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  if (created.status === "SEATED") {
    await startTurnover(created.id, input.diningDurationMinutes);
    return prisma.reservation.findUniqueOrThrow({
      where: { id: created.id },
      include: { customer: true, table: true },
    });
  }
  return created;
}

export async function assignTable(reservationId: string, tableId: string, actor = "Staff") {
  const assigned = await prisma.$transaction(
    async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: { table: true, customer: true },
      });
      if (!reservation) throw new AppError("Reservation not found.", 404);
      if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(reservation.status)) {
        throw new AppError("This reservation can no longer be assigned a table.");
      }

      await lockTable(tx, tableId);
      const table = await tx.restaurantTable.findUnique({ where: { id: tableId } });
      if (!table) throw new AppError("Table not found.", 404);
      if (table.capacity < reservation.guests) {
        throw new AppError(`Table ${table.number} seats ${table.capacity} and cannot take ${reservation.guests} guests.`);
      }
      if (reservation.status === "SEATED" && (table.status === "OCCUPIED" || table.status === "CLEANING")) {
        throw new AppError(`Table ${table.number} is ${table.status.toLowerCase()} and cannot be assigned.`, 409);
      }
      if (table.status === "CLEANING" && reservation.status !== "SEATED") {
        const conflictsAnyway = await findOverlaps(
          tx,
          tableId,
          reservation.date,
          reservation.startTime,
          reservation.endTime,
          reservation.id,
        );
        if (table.status === "CLEANING" && reservation.date) {
          // Cleaning blocks immediate seating; future bookings may still use the table later today only if not seating now.
        }
        if (conflictsAnyway.length) {
          throw new AppError(`Table ${table.number} is already reserved for an overlapping time.`, 409);
        }
      }

      const conflicts = await findOverlaps(
        tx,
        tableId,
        reservation.date,
        reservation.startTime,
        reservation.endTime,
        reservation.id,
      );
      if (conflicts.length > 0) {
        throw new AppError(`Table ${table.number} is already reserved for an overlapping time.`, 409);
      }
      if (table.status === "OCCUPIED" && reservation.tableId !== tableId) {
        throw new AppError(`Table ${table.number} is occupied and cannot be assigned.`, 409);
      }
      if (table.status === "OCCUPIED" && reservation.status === "SEATED" && reservation.tableId !== tableId) {
        throw new AppError(`Table ${table.number} is occupied.`, 409);
      }
      if (table.status === "CLEANING" && reservation.status !== "COMPLETED") {
        const seatingNow = reservation.status === "CHECKED_IN" || reservation.status === "SEATED";
        if (seatingNow) throw new AppError(`Table ${table.number} is being cleaned and cannot be assigned.`, 409);
      }

      const previousTableId = reservation.tableId;
      const updated = await tx.reservation.update({
        where: { id: reservationId },
        data: { tableId },
        include: { customer: true, table: true },
      });
      if (previousTableId && previousTableId !== tableId) await refreshTableStatus(tx, previousTableId);
      await refreshTableStatus(tx, tableId);
      if (updated.status === "SEATED") {
        await tx.restaurantTable.update({ where: { id: tableId }, data: { status: "OCCUPIED" } });
        if (previousTableId && previousTableId !== tableId) {
          await tx.restaurantTable.update({ where: { id: previousTableId }, data: { status: "CLEANING" } });
        }
      }
      await logActivity(
        "TABLE_ASSIGNED",
        `${actor} assigned ${updated.customer.name} (${updated.code}) to table ${table.number}.`,
      );
      return updated;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
  if (assigned.status === "SEATED") await startTurnover(assigned.id);
  return assigned;
}
