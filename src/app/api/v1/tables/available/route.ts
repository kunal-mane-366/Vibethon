import { NextRequest } from "next/server";
import { fail, ok, serverError } from "@/lib/http";
import { recommendTables } from "@/lib/seating";
import { isValidDate, isValidTime, isPastSlot } from "@/lib/time";
import { isValidGuests } from "@/lib/validation";
import { DEFAULT_DURATION } from "@/lib/constants";

export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date") || "";
    const time = req.nextUrl.searchParams.get("time") || "";
    const guests = Number(req.nextUrl.searchParams.get("guests"));
    const duration = Number(req.nextUrl.searchParams.get("duration") || DEFAULT_DURATION);
    const immediate = req.nextUrl.searchParams.get("immediate") === "1";
    const exclude = req.nextUrl.searchParams.get("exclude") || undefined;

    if (!isValidDate(date)) return fail("Please choose a valid reservation date.");
    if (!isValidTime(time)) return fail("Please choose a valid reservation time.");
    if (!isValidGuests(guests)) return fail("Guest count must be between 1 and 20.");
    if (!immediate && isPastSlot(date, time)) return fail("Reservations cannot be made for a past date or time.");

    const result = await recommendTables({
      date,
      startTime: time,
      guests,
      durationMinutes: Number.isFinite(duration) ? duration : DEFAULT_DURATION,
      excludeReservationId: exclude,
      forImmediateSeating: immediate,
    });
    return ok(result);
  } catch (error) {
    return serverError(error);
  }
}
