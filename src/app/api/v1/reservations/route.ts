import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { createReservation, AppError, isConflictError } from "@/lib/reservations";
import { logActivity } from "@/lib/activity";
import { requireStaff } from "@/lib/auth";
import { RESERVATION_STATUSES } from "@/lib/constants";

export async function GET(req: NextRequest) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const date = req.nextUrl.searchParams.get("date") || undefined;
    const status = req.nextUrl.searchParams.get("status") || undefined;
    if (status && !RESERVATION_STATUSES.includes(status as (typeof RESERVATION_STATUSES)[number])) {
      return fail("Invalid reservation status filter.");
    }
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const upcoming = req.nextUrl.searchParams.get("upcoming") === "1";

    const reservations = await prisma.reservation.findMany({
      where: {
        ...(date ? { date } : {}),
        ...(status ? { status: status as never } : {}),
        ...(upcoming ? { date: { gte: date || new Date().toISOString().slice(0, 10) } } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: "insensitive" } },
                { customer: { name: { contains: q, mode: "insensitive" } } },
                { customer: { phone: { contains: q } } },
                { customer: { email: { contains: q, mode: "insensitive" } } },
                { table: { number: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: { customer: true, table: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 200,
    });
    return ok({ reservations });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Please send valid reservation details.");
    const reservation = await createReservation(body);
    await logActivity(
      "RESERVATION_CREATED",
      `${reservation.customer.name} booked ${reservation.code} for ${reservation.guests} guests at ${reservation.startTime} on ${reservation.date}.`,
    );
    return ok({ reservation }, 201);
  } catch (error) {
    if (error instanceof AppError) return fail(error.message, error.status);
    if (isConflictError(error)) {
      return fail("This table was just booked by someone else. Please choose another table.", 409);
    }
    return serverError(error);
  }
}
