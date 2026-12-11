import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { digitsOnly } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const code = (req.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
    const phone = (req.nextUrl.searchParams.get("phone") || "").trim();
    if (!code || !phone) return fail("Enter both reservation code and phone number.");

    const reservation = await prisma.reservation.findUnique({
      where: { code },
      include: { customer: true, table: true },
    });
    if (!reservation || digitsOnly(reservation.customer.phone) !== digitsOnly(phone)) {
      return fail("No reservation matched that code and phone number.", 404);
    }
    return ok({ reservation });
  } catch (error) {
    return serverError(error);
  }
}
