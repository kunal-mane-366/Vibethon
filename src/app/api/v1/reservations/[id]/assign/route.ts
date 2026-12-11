import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { assignTable, AppError, isConflictError } from "@/lib/reservations";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const { id } = await context.params;
    const body = await req.json();
    if (!body.tableId) return fail("Please choose a table.");
    const reservation = await assignTable(id, String(body.tableId), user.name);
    return ok({ reservation });
  } catch (error) {
    if (error instanceof AppError) return fail(error.message, error.status);
    if (isConflictError(error)) return fail("This table was just booked by someone else. Please choose another table.", 409);
    return serverError(error);
  }
}
