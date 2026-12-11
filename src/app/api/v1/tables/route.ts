import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { todayISO } from "@/lib/time";
import { refreshQueueQuietly } from "@/lib/queue";
import { listTurnovers } from "@/lib/turnover";

export async function GET() {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const today = todayISO();
    const tables = await prisma.restaurantTable.findMany({
      orderBy: { number: "asc" },
      include: {
        reservations: {
          where: {
            date: today,
            status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "SEATED"] },
          },
          include: { customer: true },
          orderBy: { startTime: "asc" },
        },
      },
    });
    const monitor = await listTurnovers();
    return ok({
      tables: tables.map((table) => ({
        ...table,
        turnover: monitor.tables.find((item) => item.tableId === table.id && item.reservationId) || null,
      })),
      serverNow: monitor.serverNow,
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const body = await req.json();
    const number = String(body.number || "").trim().toUpperCase();
    const capacity = Number(body.capacity);
    const zone = String(body.zone || "Main Dining").trim();
    if (!number) return fail("Table number is required.");
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) {
      return fail("Table capacity must be a whole number between 1 and 20.");
    }
    const exists = await prisma.restaurantTable.findUnique({ where: { number } });
    if (exists) return fail("A table with this number already exists.", 409);
    const table = await prisma.restaurantTable.create({
      data: {
        number,
        capacity,
        zone,
        shape: capacity >= 6 ? "rect" : "round",
        status: "AVAILABLE",
      },
    });
    await refreshQueueQuietly();
    await logActivity("TABLE_CREATED", `${user.name} added table ${number} with ${capacity} seats.`);
    return ok({ table }, 201);
  } catch (error) {
    return serverError(error);
  }
}
