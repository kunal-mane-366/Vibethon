import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { refreshTableStatus } from "@/lib/seating";
import { logActivity } from "@/lib/activity";
import { refreshQueueQuietly } from "@/lib/queue";
import { releaseTurnover } from "@/lib/turnover";

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const reservation = await prisma.reservation.findUnique({ where: { id }, include: { customer: true } });
    if (!reservation) return fail("Reservation not found.", 404);
    if (reservation.status === "CANCELLED") return fail("This reservation is already cancelled.");
    if (reservation.status === "COMPLETED") return fail("A completed reservation cannot be cancelled.");

    const updated = await prisma.reservation.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: { customer: true, table: true },
    });
    if (reservation.status === "SEATED") await releaseTurnover(id);
    if (reservation.tableId) {
      if (reservation.status === "SEATED") {
        await prisma.restaurantTable.update({ where: { id: reservation.tableId }, data: { status: "CLEANING" } });
      } else {
        await refreshTableStatus(prisma, reservation.tableId);
      }
    }
    await refreshQueueQuietly();
    await logActivity("RESERVATION_CANCELLED", `${reservation.customer.name} cancelled ${reservation.code}.`);
    return ok({ reservation: updated });
  } catch (error) {
    return serverError(error);
  }
}
