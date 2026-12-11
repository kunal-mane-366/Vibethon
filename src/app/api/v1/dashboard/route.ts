import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { nowTime, todayISO } from "@/lib/time";
import { requireStaff } from "@/lib/auth";
import { demoRecordWhere, displayActivityDetail, displayCustomerName, isTestRecord } from "@/lib/records";

export async function GET() {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const today = todayISO();
    const tables = await prisma.restaurantTable.findMany();
    const totalTables = tables.length;
    const available = tables.filter((t) => t.status === "AVAILABLE").length;
    const reserved = tables.filter((t) => t.status === "RESERVED").length;
    const occupied = tables.filter((t) => t.status === "OCCUPIED").length;
    const cleaning = tables.filter((t) => t.status === "CLEANING").length;
    const seats = tables.reduce((sum, t) => sum + t.capacity, 0);
    const occupiedSeats = tables.filter((t) => t.status === "OCCUPIED").reduce((sum, t) => sum + t.capacity, 0);
    const occupancy = seats === 0 ? 0 : Math.round((occupiedSeats / seats) * 100);

    const todayReservations = await prisma.reservation.findMany({
      where: { date: today },
      include: { customer: true, table: true },
      orderBy: { startTime: "asc" },
    });
    const upcoming = await prisma.reservation.findMany({
      where: {
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
        OR: [{ date: { gt: today } }, { date: today, startTime: { gte: nowTime() } }],
        ...demoRecordWhere,
      },
      include: { customer: true, table: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 5,
    });
    const waiting = await prisma.waitingListEntry.count({ where: { status: "WAITING" } });
    const waitingPreview = await prisma.waitingListEntry.findMany({
      where: { status: "WAITING" },
      orderBy: [{ priority: "desc" }, { arrivedAt: "asc" }],
      take: 4,
    });
    const checkedIn = todayReservations.filter((r) => r.status === "CHECKED_IN" || r.status === "SEATED").length;
    const activityRows = await prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 6 });
    const activity = activityRows.map((item) => ({ ...item, detail: displayActivityDetail(item.detail) }));
    const history = await prisma.reservation.findMany({
      where: demoRecordWhere,
      include: { customer: true, table: true },
      orderBy: { createdAt: "desc" },
      take: 6,
    });

    const statusCounts = todayReservations.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {});

    const trendStart = new Date();
    trendStart.setDate(trendStart.getDate() - 6);
    const trendFrom = `${trendStart.getFullYear()}-${String(trendStart.getMonth() + 1).padStart(2, "0")}-${String(trendStart.getDate()).padStart(2, "0")}`;
    const recent = await prisma.reservation.findMany({
      where: { date: { gte: trendFrom } },
      select: { date: true, startTime: true, status: true },
    });
    const trends = Array.from({ length: 7 }, (_, index) => {
      const day = new Date();
      day.setDate(day.getDate() - (6 - index));
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return { date, count: recent.filter((item) => item.date === date).length };
    });
    const peakMap = recent
      .filter((item) => item.status !== "CANCELLED")
      .reduce<Record<string, number>>((acc, item) => {
        const hour = item.startTime.slice(0, 2) + ":00";
        acc[hour] = (acc[hour] || 0) + 1;
        return acc;
      }, {});
    const peakHours = Object.entries(peakMap)
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => a.hour.localeCompare(b.hour));

    return ok({
      stats: {
        totalTables,
        available,
        reserved,
        occupied,
        cleaning,
        todayReservations: todayReservations.length,
        checkedIn,
        waiting,
        occupancy,
        totalReservations: await prisma.reservation.count(),
        seats,
      },
      todayReservations: todayReservations.map((item) => ({
        ...item,
        testRecord: isTestRecord({
          name: item.customer.name,
          phone: item.customer.phone,
          specialRequests: item.specialRequests,
        }),
        customer: { ...item.customer, name: displayCustomerName(item.customer.name, true) },
      })),
      upcoming: upcoming.map((item) => ({
        ...item,
        customer: { ...item.customer, name: displayCustomerName(item.customer.name, true) },
      })),
      activity,
      history: history.map((item) => ({
        ...item,
        customer: { ...item.customer, name: displayCustomerName(item.customer.name, true) },
      })),
      waitingPreview: waitingPreview.map((item) => ({
        ...item,
        name: displayCustomerName(item.name, true),
        testRecord: isTestRecord({ name: item.name, phone: item.phone }),
      })),
      statusCounts,
      trends,
      peakHours,
      tables,
    });
  } catch (error) {
    return serverError(error);
  }
}
