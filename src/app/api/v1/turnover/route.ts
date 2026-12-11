import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { requireManager, requireStaff } from "@/lib/auth";
import { listTurnovers, setDefaultDiningMinutes, validDiningMinutes } from "@/lib/turnover";
import { logActivity } from "@/lib/activity";

export async function GET() {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    return ok(await listTurnovers());
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireManager();
    if (!user) return fail("Only a manager can change the default dining duration.", 403);
    const body = await req.json();
    const minutes = validDiningMinutes(body.defaultDiningMinutes);
    if (!minutes) return fail("Default dining duration must be between 15 and 240 minutes.");
    await setDefaultDiningMinutes(minutes);
    await logActivity("TURNOVER_DEFAULT", `${user.name} set the default dining duration to ${minutes} minutes.`);
    return ok(await listTurnovers());
  } catch (error) {
    return serverError(error);
  }
}
