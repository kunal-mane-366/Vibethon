import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { refreshQueueNotifications } from "@/lib/queue";
import { logActivity } from "@/lib/activity";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    const priority = Number(body.priority);
    if (!Number.isInteger(priority) || priority < 0 || priority > 20) {
      return fail("Queue priority must be a whole number between 0 and 20.");
    }
    const entry = await prisma.waitingListEntry.findUnique({ where: { id } });
    if (!entry || entry.status !== "WAITING") return fail("This guest is not on the waiting list.", 404);
    await prisma.waitingListEntry.update({ where: { id }, data: { priority } });
    await logActivity("WAITLIST_PRIORITY", `${user.name} changed queue priority for ${entry.name} to ${priority}.`);
    return ok({ queue: await refreshQueueNotifications() });
  } catch (error) {
    return serverError(error);
  }
}
