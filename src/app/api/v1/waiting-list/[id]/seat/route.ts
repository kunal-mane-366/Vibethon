import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { createReservation, AppError, isConflictError } from "@/lib/reservations";
import { refreshQueueNotifications } from "@/lib/queue";
import { logActivity } from "@/lib/activity";
import { todayISO, nowTime } from "@/lib/time";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const entry = await prisma.waitingListEntry.findUnique({ where: { id } });
    if (!entry || entry.status !== "WAITING") return fail("This guest is not on the waiting list.", 404);

    const reservation = await createReservation({
      name: entry.name,
      phone: entry.phone,
      date: todayISO(),
      startTime: nowTime(),
      guests: entry.guests,
      tableId: body.tableId,
      source: "WAITLIST",
      diningDurationMinutes: body.diningDurationMinutes,
      immediate: true,
      allowPast: true,
      status: "SEATED",
    });

    await prisma.waitingListEntry.update({
      where: { id },
      data: { status: "SEATED", seatedTableId: reservation.tableId, linkActive: false },
    });
    await logActivity("WAITLIST_SEATED", `${user.name} seated ${entry.name} at table ${reservation.table?.number}.`);
    return ok({ reservation, queue: await refreshQueueNotifications() });
  } catch (error) {
    if (error instanceof AppError) return fail(error.message, error.status);
    if (isConflictError(error)) return fail("This table was just booked by someone else. Please choose another table.", 409);
    return serverError(error);
  }
}
