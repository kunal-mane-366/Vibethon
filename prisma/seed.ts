import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function todayISO() {
  const date = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function main() {
  const tables = [
    { number: "T1", capacity: 2, zone: "Window", shape: "round" },
    { number: "T2", capacity: 2, zone: "Window", shape: "round" },
    { number: "T3", capacity: 4, zone: "Main Dining", shape: "round" },
    { number: "T4", capacity: 4, zone: "Main Dining", shape: "round" },
    { number: "T5", capacity: 6, zone: "Family Hall", shape: "rect" },
    { number: "T6", capacity: 8, zone: "Private Alcove", shape: "rect" },
    { number: "T7", capacity: 2, zone: "Terrace", shape: "round" },
    { number: "T8", capacity: 4, zone: "Terrace", shape: "round" },
    { number: "T9", capacity: 4, zone: "Main Dining", shape: "round" },
    { number: "T10", capacity: 6, zone: "Family Hall", shape: "rect" },
  ];

  for (const table of tables) {
    await prisma.restaurantTable.upsert({
      where: { number: table.number },
      update: {},
      create: { ...table, status: "AVAILABLE" },
    });
  }

  const staff = [
    { name: "Asha Reception", email: "staff@seatflow.demo", password: "staff123", role: "STAFF" as const },
    { name: "Rohan Manager", email: "manager@seatflow.demo", password: "manager123", role: "MANAGER" as const },
  ];
  for (const user of staff) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        name: user.name,
        email: user.email,
        passwordHash: hashPassword(user.password),
        role: user.role,
      },
    });
  }

  const existing = await prisma.reservation.count();
  if (existing === 0) {
    const all = await prisma.restaurantTable.findMany();
    const byNumber = Object.fromEntries(all.map((table) => [table.number, table]));
    const today = todayISO();

    const samples = [
      { name: "Meera Shah", phone: "9876501001", email: "meera@example.com", table: "T3", start: "12:30", guests: 4, status: "COMPLETED" as const },
      { name: "Arjun Patel", phone: "9876501002", email: "arjun@example.com", table: "T1", start: "13:00", guests: 2, status: "SEATED" as const },
      { name: "Leela Nair", phone: "9876501003", email: "leela@example.com", table: "T5", start: "19:00", guests: 5, status: "CONFIRMED" as const },
      { name: "Kabir Rao", phone: "9876501004", email: "kabir@example.com", table: "T4", start: "19:30", guests: 3, status: "CONFIRMED" as const },
      { name: "Nina Das", phone: "9876501005", email: "nina@example.com", table: "T8", start: "20:00", guests: 4, status: "CHECKED_IN" as const },
    ];

    for (const sample of samples) {
      const customer = await prisma.customer.create({
        data: { name: sample.name, phone: sample.phone, email: sample.email },
      });
      const [h, m] = sample.start.split(":").map(Number);
      const endMinutes = h * 60 + m + 90;
      const end = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
      await prisma.reservation.create({
        data: {
          code: `SF-${sample.table}${sample.start.replace(":", "")}`,
          customerId: customer.id,
          tableId: byNumber[sample.table].id,
          date: today,
          startTime: sample.start,
          endTime: end,
          guests: sample.guests,
          status: sample.status,
          source: "ONLINE",
        },
      });
    }

    const futureCustomer = await prisma.customer.create({
      data: { name: "Dev Iyer", phone: "9876501006", email: "dev@example.com" },
    });
    await prisma.reservation.create({
      data: {
        code: "SF-FUTURE1",
        customerId: futureCustomer.id,
        tableId: byNumber.T6.id,
        date: addDays(1),
        startTime: "19:00",
        endTime: "20:30",
        guests: 7,
        status: "CONFIRMED",
      },
    });

    await prisma.restaurantTable.update({ where: { id: byNumber.T1.id }, data: { status: "OCCUPIED" } });
    await prisma.restaurantTable.update({ where: { id: byNumber.T5.id }, data: { status: "RESERVED" } });
    await prisma.restaurantTable.update({ where: { id: byNumber.T4.id }, data: { status: "RESERVED" } });
    await prisma.restaurantTable.update({ where: { id: byNumber.T8.id }, data: { status: "RESERVED" } });
    await prisma.restaurantTable.update({ where: { id: byNumber.T2.id }, data: { status: "CLEANING" } });

    await prisma.waitingListEntry.create({
      data: { name: "Priya Menon", phone: "9876502001", guests: 3, estimatedWaitMins: 18 },
    });
    await prisma.waitingListEntry.create({
      data: { name: "Omar Khan", phone: "9876502002", guests: 2, estimatedWaitMins: 28 },
    });

    await prisma.activityLog.create({
      data: { action: "SEED", detail: "Sample restaurant floor, reservations, and waiting list loaded." },
    });
  }

  await prisma.appSetting.upsert({
    where: { key: "durationMinutes" },
    update: { value: "90" },
    create: { key: "durationMinutes", value: "90" },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
