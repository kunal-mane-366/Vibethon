import { prisma } from "./prisma";

export async function logActivity(action: string, detail: string) {
  await prisma.activityLog.create({ data: { action, detail } });
}
