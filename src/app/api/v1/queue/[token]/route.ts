import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { publicQueueStatus, refreshQueueNotifications } from "@/lib/queue";

export async function GET(_req: NextRequest, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    await refreshQueueNotifications();
    const status = await publicQueueStatus(token);
    if (!status.found) return fail("Queue link not found.", 404);
    if (!status.active) return fail(status.message, 410, { status });
    return ok({ status });
  } catch (error) {
    return serverError(error);
  }
}
