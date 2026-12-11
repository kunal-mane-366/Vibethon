import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { listTurnovers, updateTurnover } from "@/lib/turnover";
import { logActivity } from "@/lib/activity";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    if (body.extendMinutes !== undefined && user.role !== "MANAGER" && user.role !== "STAFF") {
      return fail("Only staff can adjust dining time.", 403);
    }
    const updated = await updateTurnover(id, {
      extendMinutes: body.extendMinutes,
      expectedReleaseAt: body.expectedReleaseAt,
      diningDurationMinutes: body.diningDurationMinutes,
      version: body.version,
    });
    await logActivity("TURNOVER_UPDATED", `${user.name} updated the expected release time for a seated table.`);
    const monitor = await listTurnovers();
    return ok({ turnover: updated, ...monitor });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the table timer.";
    const status = error instanceof Error && "status" in error ? Number((error as Error & { status?: number }).status) || 400 : 400;
    if (message.includes("no longer active") || message.includes("Extension") || message.includes("duration") || message.includes("release time") || message.includes("someone else")) {
      return fail(message, status === 409 ? 409 : 400);
    }
    return serverError(error);
  }
}
