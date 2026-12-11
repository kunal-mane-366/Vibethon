import { Prisma } from "@prisma/client";

export function looksUnsafe(value: string) {
  return /<script|<\/?[a-z][^>]*>|onerror\s*=|javascript:|DROP\s+TABLE|;\s*--/i.test(value);
}

export function isTestRecord(input: { name?: string | null; phone?: string | null; specialRequests?: string | null }) {
  const name = (input.name || "").trim();
  const phone = input.phone || "";
  const requests = input.specialRequests || "";
  return (
    /^QA([\s-]|$)/i.test(name) ||
    name === "Browser Guest" ||
    phone.startsWith("900000") ||
    looksUnsafe(name) ||
    looksUnsafe(requests) ||
    /<b>/i.test(name)
  );
}

export function displayCustomerName(name: string, maskUnsafe = false) {
  if (maskUnsafe && looksUnsafe(name)) return "Security test record";
  return name;
}

export function displayActivityDetail(detail: string) {
  if (!looksUnsafe(detail)) return detail;
  return detail
    .replace(/<script[\s\S]*?<\/script>/gi, "Security test record")
    .replace(/<[^>]+>/g, "")
    .replace(/Robert'\);\s*DROP TABLE customers;--/gi, "Security test record");
}

export const testRecordWhere: Prisma.ReservationWhereInput = {
  OR: [
    { customer: { name: { startsWith: "QA", mode: "insensitive" } } },
    { customer: { name: "Browser Guest" } },
    { customer: { phone: { startsWith: "900000" } } },
    { customer: { name: { contains: "<script", mode: "insensitive" } } },
    { customer: { name: { contains: "DROP TABLE", mode: "insensitive" } } },
    { specialRequests: { contains: "<script", mode: "insensitive" } },
    { customer: { name: { contains: "<b>", mode: "insensitive" } } },
  ],
};

export const demoRecordWhere: Prisma.ReservationWhereInput = {
  AND: [
    { NOT: { customer: { name: { startsWith: "QA", mode: "insensitive" } } } },
    { customer: { name: { not: "Browser Guest" } } },
    { NOT: { customer: { phone: { startsWith: "900000" } } } },
    { NOT: { customer: { name: { contains: "<script", mode: "insensitive" } } } },
    { NOT: { customer: { name: { contains: "DROP TABLE", mode: "insensitive" } } } },
    { NOT: { customer: { name: { contains: "<b>", mode: "insensitive" } } } },
    {
      OR: [
        { specialRequests: null },
        { NOT: { specialRequests: { contains: "<script", mode: "insensitive" } } },
      ],
    },
  ],
};
