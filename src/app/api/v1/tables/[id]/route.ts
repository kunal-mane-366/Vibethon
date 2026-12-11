import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { TABLE_STATUSES } from "@/lib/constants";
import { refreshTableStatus } from "@/lib/seating";
import { refreshQueueQuietly } from "@/lib/queue";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    const table = await prisma.restaurantTable.findUnique({ where: { id } });
    if (!table) return fail("Table not found.", 404);

    const data: { capacity?: number; zone?: string; number?: string; status?: (typeof TABLE_STATUSES)[number]; notes?: string } = {};
    if (body.capacity !== undefined) {
      const capacity = Number(body.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) {
        return fail("Table capacity must be a whole number between 1 and 20.");
      }
      data.capacity = capacity;
    }
    if (body.zone !== undefined) data.zone = String(body.zone).trim() || table.zone;
    if (body.number !== undefined) {
      const number = String(body.number).trim().toUpperCase();
      if (!number) return fail("Table number is required.");
      data.number = number;
    }
    if (body.notes !== undefined) data.notes = String(body.notes);
    if (body.status !== undefined) {
      if (!TABLE_STATUSES.includes(body.status)) return fail("Invalid table status.");
      data.status = body.status;
    }

    const updated = await prisma.restaurantTable.update({ where: { id }, data });
    if (body.status === "AVAILABLE") {
      await refreshTableStatus(prisma, id);
    }
    await refreshQueueQuietly();
    await logActivity("TABLE_UPDATED", `${user.name} updated table ${updated.number}.`);
    const fresh = await prisma.restaurantTable.findUnique({ where: { id } });
    return ok({ table: fresh });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    if (user.role !== "MANAGER") return fail("Only a manager can remove tables.", 403);
    const { id } = await context.params;
    const active = await prisma.reservation.count({
      where: { tableId: id, status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "SEATED"] } },
    });
    if (active > 0) return fail("This table still has active reservations and cannot be removed.", 409);
    await prisma.reservation.updateMany({ where: { tableId: id }, data: { tableId: null } });
    await prisma.restaurantTable.delete({ where: { id } });
    await refreshQueueQuietly();
    await logActivity("TABLE_REMOVED", `${user.name} removed a table.`);
    return ok({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
