import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { refreshTableStatus } from "@/lib/seating";
import { logActivity } from "@/lib/activity";
import { todayISO } from "@/lib/time";
import { refreshQueueQuietly } from "@/lib/queue";
import { releaseTurnover, startTurnover } from "@/lib/turnover";

const ACTIONS: Record<string, { status: "CHECKED_IN" | "SEATED" | "COMPLETED" | "NO_SHOW" | "CONFIRMED"; from: string[] }> = {
  "check-in": { status: "CHECKED_IN", from: ["PENDING", "CONFIRMED"] },
  seat: { status: "SEATED", from: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
  complete: { status: "COMPLETED", from: ["SEATED", "CHECKED_IN"] },
  "no-show": { status: "NO_SHOW", from: ["PENDING", "CONFIRMED"] },
  confirm: { status: "CONFIRMED", from: ["PENDING"] },
};

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    const action = ACTIONS[String(body.action || "")];
    if (!action) return fail("Unknown reservation action.");

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: { customer: true, table: true },
    });
    if (!reservation) return fail("Reservation not found.", 404);
    if (!action.from.includes(reservation.status)) {
      return fail(`Cannot ${body.action} a reservation that is ${reservation.status.replace("_", " ").toLowerCase()}.`);
    }
    if (action.status === "SEATED" && !reservation.tableId) {
      return fail("Assign a table before seating this party.");
    }
    if (action.status === "SEATED" && reservation.table) {
      if (reservation.table.status === "CLEANING") {
        return fail(`Table ${reservation.table.number} is being cleaned.`);
      }
      if (reservation.table.status === "OCCUPIED") {
        const other = await prisma.reservation.findFirst({
          where: { tableId: reservation.tableId, status: "SEATED", id: { not: reservation.id }, date: todayISO() },
        });
        if (other) return fail(`Table ${reservation.table.number} is already occupied.`);
      }
    }

    const updated = await prisma.reservation.update({
      where: { id },
      data: { status: action.status },
      include: { customer: true, table: true },
    });

    if (action.status === "SEATED") {
      await startTurnover(id, body.diningDurationMinutes);
    }
    if (action.status === "COMPLETED") {
      await releaseTurnover(id);
    }

    if (reservation.tableId) {
      if (action.status === "SEATED") {
        await prisma.restaurantTable.update({ where: { id: reservation.tableId }, data: { status: "OCCUPIED" } });
      } else if (action.status === "COMPLETED") {
        await prisma.restaurantTable.update({ where: { id: reservation.tableId }, data: { status: "CLEANING" } });
      } else if (action.status === "NO_SHOW") {
        await refreshTableStatus(prisma, reservation.tableId);
      } else if (action.status === "CHECKED_IN") {
        await prisma.restaurantTable.update({ where: { id: reservation.tableId }, data: { status: "RESERVED" } });
      } else {
        await refreshTableStatus(prisma, reservation.tableId);
      }
    }

    await refreshQueueQuietly();
    await logActivity(
      `RESERVATION_${action.status}`,
      `${user.name} marked ${reservation.customer.name} (${reservation.code}) as ${action.status.replace("_", " ").toLowerCase()}.`,
    );
    return ok({ reservation: updated });
  } catch (error) {
    return serverError(error);
  }
}
