import { RESTAURANT, DEFAULT_DURATION } from "@/lib/constants";
import { timeSlots } from "@/lib/time";
import { ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const tables = await prisma.restaurantTable.count();
  const seats = await prisma.restaurantTable.aggregate({ _sum: { capacity: true } });
  return ok({
    ...RESTAURANT,
    durationMinutes: DEFAULT_DURATION,
    timeSlots: timeSlots(),
    tableCount: tables,
    seatCount: seats._sum.capacity ?? 0,
  });
}
