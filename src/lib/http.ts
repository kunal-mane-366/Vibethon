import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function serverError(error: unknown) {
  console.error(error);
  return fail("Something went wrong while saving this request. Please try again.", 500);
}
