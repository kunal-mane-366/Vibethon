import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { qrSvg } from "@/lib/qr";

export async function GET(req: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const entry = await prisma.waitingListEntry.findUnique({ where: { accessToken: token } });
  if (!entry || !entry.linkActive || entry.status !== "WAITING") {
    return NextResponse.json({ error: "This queue link is no longer active." }, { status: 410 });
  }
  const origin = process.env.APP_ORIGIN || req.nextUrl.origin;
  const svg = qrSvg(`${origin}/queue/${token}`);
  return new NextResponse(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" },
  });
}
