import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { refreshQueueNotifications } from "@/lib/queue";
import { logActivity } from "@/lib/activity";

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const entry = await prisma.waitingListEntry.findUnique({ where: { id } });
    if (!entry) return fail("Waiting list entry not found.", 404);
    await prisma.waitingListEntry.update({ where: { id }, data: { status: "REMOVED", linkActive: false } });
    await logActivity("WAITLIST_REMOVED", `${user.name} removed ${entry.name} from the waiting list.`);
    return ok({ queue: await refreshQueueNotifications() });
  } catch (error) {
    return serverError(error);
  }
}
