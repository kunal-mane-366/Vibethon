import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const rows = await prisma.reservation.findMany({
  include: { customer: true, table: true },
  orderBy: { createdAt: "desc" },
});

function isTest(row) {
  const name = row.customer.name || "";
  const phone = row.customer.phone || "";
  const requests = row.specialRequests || "";
  return (
    /^QA/i.test(name) ||
    name === "Browser Guest" ||
    phone.startsWith("900000") ||
    /script|DROP TABLE/i.test(name) ||
    /script/i.test(requests)
  );
}

const test = rows.filter(isTest);
const other = rows.filter((row) => !isTest(row));
console.log(JSON.stringify({
  total: rows.length,
  test: test.length,
  other: other.length,
  otherNames: [...new Set(other.map((row) => row.customer.name))],
  sampleOther: other.slice(0, 15).map((row) => ({
    code: row.code,
    name: row.customer.name,
    phone: row.customer.phone,
    date: row.date,
    status: row.status,
    source: row.source,
  })),
  sampleTest: test.slice(0, 12).map((row) => ({
    code: row.code,
    name: row.customer.name.slice(0, 50),
    phone: row.customer.phone,
    date: row.date,
    status: row.status,
    source: row.source,
  })),
}, null, 2));

await prisma.$disconnect();
