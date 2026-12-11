import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { createReservation, AppError, isConflictError } from "@/lib/reservations";
import { logActivity } from "@/lib/activity";
import { todayISO, nowTime } from "@/lib/time";
import { refreshQueueQuietly } from "@/lib/queue";

export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const body = await req.json();
    const reservation = await createReservation({
      name: body.name,
      phone: body.phone,
      email: body.email || "",
      date: todayISO(),
      startTime: body.startTime || nowTime(),
      guests: body.guests,
      tableId: body.tableId,
      specialRequests: body.specialRequests,
      source: "WALK_IN",
      diningDurationMinutes: body.diningDurationMinutes,
      immediate: true,
      allowPast: true,
      status: "SEATED",
    });
    await refreshQueueQuietly();
    await logActivity("WALK_IN", `${user.name} seated walk-in ${reservation.customer.name} at ${reservation.table?.number}.`);
    return ok({ reservation }, 201);
  } catch (error) {
    if (error instanceof AppError) return fail(error.message, error.status);
    if (isConflictError(error)) return fail("This table was just booked by someone else. Please choose another table.", 409);
    return serverError(error);
  }
}
