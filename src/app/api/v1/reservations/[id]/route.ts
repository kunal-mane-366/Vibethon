import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { AppError, isConflictError } from "@/lib/reservations";
import { findOverlaps, lockTable, recommendTables, refreshTableStatus } from "@/lib/seating";
import { addMinutes, isPastSlot, isValidDate, isValidTime } from "@/lib/time";
import { isValidEmail, isValidGuests, isValidName, isValidPhone } from "@/lib/validation";
import { DEFAULT_DURATION } from "@/lib/constants";
import { logActivity } from "@/lib/activity";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const reservation = await prisma.reservation.findFirst({
      where: { OR: [{ id }, { code: id.toUpperCase() }] },
      include: { customer: true, table: true },
    });
    if (!reservation) return fail("Reservation not found.", 404);
    return ok({ reservation });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const updated = await prisma.$transaction(
      async (tx) => {
        const reservation = await tx.reservation.findUnique({
          where: { id },
          include: { customer: true, table: true },
        });
        if (!reservation) throw new AppError("Reservation not found.", 404);
        if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(reservation.status)) {
          throw new AppError("This reservation can no longer be changed.");
        }

        const name = body.name !== undefined ? String(body.name).trim() : reservation.customer.name;
        const phone = body.phone !== undefined ? String(body.phone).trim() : reservation.customer.phone;
        const email = body.email !== undefined ? String(body.email).trim() : reservation.customer.email || "";
        const date = body.date !== undefined ? String(body.date) : reservation.date;
        const startTime = body.startTime !== undefined ? String(body.startTime) : reservation.startTime;
        const guests = body.guests !== undefined ? Number(body.guests) : reservation.guests;
        const duration = body.durationMinutes !== undefined ? Number(body.durationMinutes) : reservation.durationMinutes || DEFAULT_DURATION;
        const specialRequests =
          body.specialRequests !== undefined ? String(body.specialRequests).trim() : reservation.specialRequests;

        if (!isValidName(name)) throw new AppError("Customer name is required.");
        if (!isValidPhone(phone)) throw new AppError("Please enter a valid phone number.");
        if (email && !isValidEmail(email)) throw new AppError("Please enter a valid email address.");
        if (!isValidDate(date)) throw new AppError("Please choose a valid reservation date.");
        if (!isValidTime(startTime)) throw new AppError("Please choose a valid reservation time.");
        if (!isValidGuests(guests)) throw new AppError("Guest count must be between 1 and 20.");
        if (isPastSlot(date, startTime) && reservation.source !== "WALK_IN") {
          throw new AppError("Reservations cannot be moved to a past date or time.");
        }

        const endTime = addMinutes(startTime, duration);
        let tableId = body.tableId !== undefined ? String(body.tableId || "") : reservation.tableId || "";

        if (!tableId || (reservation.table && reservation.table.capacity < guests) || body.date || body.startTime || body.guests) {
          const current = tableId ? await tx.restaurantTable.findUnique({ where: { id: tableId } }) : null;
          const stillFits = current && current.capacity >= guests;
          if (!stillFits) {
            const suggestion = await recommendTables({
              date,
              startTime,
              guests,
              durationMinutes: duration,
              excludeReservationId: reservation.id,
              db: tx,
            });
            if (!suggestion.recommended) throw new AppError(suggestion.message || "No suitable table is available.", 409);
            tableId = suggestion.recommended.id;
          }
        }

        if (!tableId) throw new AppError("A table is required for this reservation.");
        await lockTable(tx, tableId);
        const table = await tx.restaurantTable.findUnique({ where: { id: tableId } });
        if (!table) throw new AppError("Selected table was not found.", 404);
        if (table.capacity < guests) {
          throw new AppError(`Table ${table.number} seats ${table.capacity} and cannot take ${guests} guests.`);
        }
        const conflicts = await findOverlaps(tx, tableId, date, startTime, endTime, reservation.id);
        if (conflicts.length > 0) {
          throw new AppError(`Table ${table.number} is already reserved for an overlapping time.`, 409);
        }

        await tx.customer.update({
          where: { id: reservation.customerId },
          data: { name, phone, email: email || null },
        });

        const previousTableId = reservation.tableId;
        const next = await tx.reservation.update({
          where: { id },
          data: {
            date,
            startTime,
            endTime,
            durationMinutes: duration,
            guests,
            specialRequests,
            tableId,
            status: body.status && typeof body.status === "string" ? body.status : reservation.status,
          },
          include: { customer: true, table: true },
        });
        if (previousTableId) await refreshTableStatus(tx, previousTableId);
        await refreshTableStatus(tx, tableId);
        return next;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await logActivity("RESERVATION_UPDATED", `Reservation ${updated.code} was updated.`);
    return ok({ reservation: updated });
  } catch (error) {
    if (error instanceof AppError) return fail(error.message, error.status);
    if (isConflictError(error)) {
      return fail("This table was just booked by someone else. Please choose another table.", 409);
    }
    return serverError(error);
  }
}
