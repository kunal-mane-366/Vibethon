import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { TABLE_STATUSES } from "@/lib/constants";
import { todayISO } from "@/lib/time";
import { refreshQueueNotifications } from "@/lib/queue";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    const status = body.status;
    if (!TABLE_STATUSES.includes(status)) return fail("Invalid table status.");

    const table = await prisma.restaurantTable.findUnique({ where: { id } });
    if (!table) return fail("Table not found.", 404);

    if (status === "AVAILABLE" || status === "CLEANING") {
      const seated = await prisma.reservation.findFirst({
        where: { tableId: id, date: todayISO(), status: "SEATED" },
      });
      if (seated && status === "AVAILABLE") {
        return fail("This table still has seated guests. Complete the reservation first.", 409);
      }
    }

    const updated = await prisma.restaurantTable.update({ where: { id }, data: { status } });
    await logActivity("TABLE_STATUS", `${user.name} marked ${updated.number} as ${status.toLowerCase()}.`);
    if (status === "AVAILABLE") await refreshQueueNotifications();
    return ok({ table: updated });
  } catch (error) {
    return serverError(error);
  }
}
