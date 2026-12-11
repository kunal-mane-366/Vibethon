import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { RESERVATION_STATUSES } from "@/lib/constants";
import { demoRecordWhere, isTestRecord, testRecordWhere } from "@/lib/records";

const SOURCES = ["ONLINE", "WALK_IN", "WAITLIST"];

export async function GET(req: NextRequest) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);

    const params = req.nextUrl.searchParams;
    const page = Math.max(1, Number(params.get("page") || 1) || 1);
    const requestedSize = Number(params.get("pageSize") || 10);
    const pageSize = requestedSize === 15 ? 15 : 10;
    const name = params.get("name")?.trim();
    const code = params.get("code")?.trim();
    const phone = params.get("phone")?.trim();
    const date = params.get("date")?.trim();
    const status = params.get("status")?.trim();
    const source = params.get("source")?.trim();
    const scope = params.get("scope") || "demo";
    const order = params.get("order") === "asc" ? "asc" : "desc";

    if (status && !RESERVATION_STATUSES.includes(status as (typeof RESERVATION_STATUSES)[number])) {
      return fail("Invalid reservation status filter.");
    }
    if (source && !SOURCES.includes(source)) return fail("Invalid booking type filter.");
    if (scope !== "demo" && scope !== "test" && scope !== "all") return fail("Invalid record scope.");

    const where: Prisma.ReservationWhereInput = {
      ...(date ? { date } : {}),
      ...(status ? { status: status as never } : {}),
      ...(source ? { source } : {}),
      ...(name ? { customer: { name: { contains: name, mode: "insensitive" } } } : {}),
      ...(code ? { code: { contains: code, mode: "insensitive" } } : {}),
      ...(phone ? { customer: { phone: { contains: phone } } } : {}),
      ...(scope === "test" ? testRecordWhere : {}),
      ...(scope === "demo" ? demoRecordWhere : {}),
    };

    const [total, rows] = await prisma.$transaction([
      prisma.reservation.count({ where }),
      prisma.reservation.findMany({
        where,
        include: { customer: true, table: true },
        orderBy: [{ date: order }, { startTime: order }, { createdAt: order }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return ok({
      reservations: rows.map((row) => ({
        ...row,
        testRecord: isTestRecord({
          name: row.customer.name,
          phone: row.customer.phone,
          specialRequests: row.specialRequests,
        }),
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      scope,
    });
  } catch (error) {
    return serverError(error);
  }
}
