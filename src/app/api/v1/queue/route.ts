import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { isValidGuests, isValidName, isValidPhone } from "@/lib/validation";
import { ensureQueueIdentity, estimateQueueWait, refreshQueueNotifications, uniqueQueueTokens } from "@/lib/queue";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Please send valid queue details.");
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const guests = Number(body.guests);
    if (!isValidName(name)) return fail("Customer name is required.");
    if (!isValidPhone(phone)) return fail("Please enter a valid phone number.");
    if (!isValidGuests(guests)) return fail("Guest count must be between 1 and 20.");

    const duplicate = await prisma.waitingListEntry.findFirst({ where: { phone, status: "WAITING" } });
    if (duplicate) {
      const ready = await ensureQueueIdentity(duplicate.id);
      if (ready?.accessToken) {
        return ok({
          entry: { token: ready.token, accessToken: ready.accessToken, queueUrl: `/queue/${ready.accessToken}` },
          existing: true,
        });
      }
    }

    let customer = await prisma.customer.findFirst({ where: { phone } });
    if (!customer) customer = await prisma.customer.create({ data: { name, phone } });
    const waitingCount = await prisma.waitingListEntry.count({ where: { status: "WAITING" } });
    const tokens = await uniqueQueueTokens();
    const entry = await prisma.waitingListEntry.create({
      data: {
        customerId: customer.id,
        name,
        phone,
        guests,
        estimatedWaitMins: await estimateQueueWait(guests, waitingCount),
        token: tokens.token,
        accessToken: tokens.accessToken,
        notifySms: Boolean(body.notifySms),
        notifyWhatsapp: Boolean(body.notifyWhatsapp),
        messagingConsent: Boolean(body.messagingConsent),
        linkActive: true,
      },
    });
    await refreshQueueNotifications();
    return ok({
      entry: { token: entry.token, accessToken: entry.accessToken, queueUrl: `/queue/${entry.accessToken}` },
      existing: false,
    }, 201);
  } catch (error) {
    return serverError(error);
  }
}
