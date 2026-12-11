import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { isValidGuests, isValidName, isValidPhone } from "@/lib/validation";
import { estimateQueueWait, refreshQueueNotifications, uniqueQueueTokens, waitingQueue } from "@/lib/queue";
import { logActivity } from "@/lib/activity";

export async function GET() {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const queue = await waitingQueue();
    return ok({ queue });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const body = await req.json();
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const guests = Number(body.guests);
    if (!isValidName(name)) return fail("Customer name is required.");
    if (!isValidPhone(phone)) return fail("Please enter a valid phone number.");
    if (!isValidGuests(guests)) return fail("Guest count must be between 1 and 20.");

    const duplicate = await prisma.waitingListEntry.findFirst({ where: { phone, status: "WAITING" } });
    if (duplicate) return fail("This phone number is already on the waiting list.", 409);

    let customer = await prisma.customer.findFirst({ where: { phone } });
    if (!customer) customer = await prisma.customer.create({ data: { name, phone } });

    const waitingCount = await prisma.waitingListEntry.count({ where: { status: "WAITING" } });
    const estimatedWaitMins = await estimateQueueWait(guests, waitingCount);
    const tokens = await uniqueQueueTokens();
    const entry = await prisma.waitingListEntry.create({
      data: {
        customerId: customer.id,
        name,
        phone,
        guests,
        estimatedWaitMins,
        notes: body.notes ? String(body.notes) : null,
        token: tokens.token,
        accessToken: tokens.accessToken,
        notifySms: Boolean(body.notifySms),
        notifyWhatsapp: Boolean(body.notifyWhatsapp),
        messagingConsent: Boolean(body.messagingConsent),
        linkActive: true,
      },
    });
    await logActivity("WAITLIST_ADDED", `${user.name} added ${name} to the waiting list for ${guests} guests.`);
    const queue = await refreshQueueNotifications();
    const created = queue.find((item) => item.id === entry.id);
    return ok({ entry: created || entry, queue }, 201);
  } catch (error) {
    return serverError(error);
  }
}
