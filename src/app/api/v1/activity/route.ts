import { prisma } from "@/lib/prisma";
import { fail, ok, serverError } from "@/lib/http";
import { requireStaff } from "@/lib/auth";

export async function GET() {
  try {
    const user = await requireStaff();
    if (!user) return fail("Please sign in as staff or manager.", 401);
    const activity = await prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
    return ok({ activity });
  } catch (error) {
    return serverError(error);
  }
}
