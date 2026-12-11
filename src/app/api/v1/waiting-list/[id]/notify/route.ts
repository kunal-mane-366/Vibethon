import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { resendQueueNotifications } from "@/lib/queue";

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const notifications = await resendQueueNotifications(id);
    return ok({ notifications });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not resend notifications.";
    if (message.includes("no longer active")) return fail(message, 409);
    return serverError(error);
  }
}
