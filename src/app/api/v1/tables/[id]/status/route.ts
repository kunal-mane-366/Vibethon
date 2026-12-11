import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { TABLE_STATUSES } from "@/lib/constants";
import { refreshQueueQuietly } from "@/lib/queue";
import { releaseTurnover } from "@/lib/turnover";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    const status = body.status;
    if (!TABLE_STATUSES.includes(status)) return fail("Invalid table status.");

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM restaurant_tables WHERE id = ${id} FOR UPDATE`;
      const table = await tx.restaurantTable.findUnique({ where: { id } });
      if (!table) return { error: "Table not found.", status: 404 as const };

      if (body.updatedAt && new Date(body.updatedAt).getTime() !== table.updatedAt.getTime()) {
        return { error: "This table was updated by someone else. Refresh and try again.", status: 409 as const };
      }
      if (body.fromStatus && body.fromStatus !== table.status) {
        return { error: "This table was updated by someone else. Refresh and try again.", status: 409 as const };
      }

      const seated = await tx.reservation.findMany({
        where: { tableId: id, status: "SEATED" },
      });

      if (seated.length > 0 && status === "AVAILABLE") {
        return { error: "This table still has seated guests. Complete the reservation first.", status: 409 as const };
      }
      if (seated.length > 0 && status === "RESERVED") {
        return { error: "This table still has seated guests and cannot be marked reserved.", status: 409 as const };
      }
      if (table.status === "OCCUPIED" && status === "OCCUPIED" && seated.length > 0) {
        return { table, unchanged: true };
      }

      if (status === "CLEANING" && seated.length > 0) {
        for (const reservation of seated) {
          await tx.reservation.update({ where: { id: reservation.id }, data: { status: "COMPLETED" } });
        }
      }

      const updated = await tx.restaurantTable.update({ where: { id }, data: { status } });
      return { table: updated, seatedIds: status === "CLEANING" ? seated.map((item) => item.id) : [] };
    });

    if ("error" in result && result.error) return fail(result.error, result.status);
    if ("seatedIds" in result && result.seatedIds) {
      for (const reservationId of result.seatedIds) await releaseTurnover(reservationId);
    }
    if (!("table" in result) || !result.table) return fail("Could not update table.", 500);

    await logActivity("TABLE_STATUS", `${user.name} marked ${result.table.number} as ${status.toLowerCase()}.`);
    await refreshQueueQuietly();
    return ok({ table: result.table });
  } catch (error) {
    return serverError(error);
  }
}
