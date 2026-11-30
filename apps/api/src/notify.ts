import type { PrismaClient } from "./generated/client.js";

export async function notifyUsers(db: PrismaClient, editionId: string, userIds: Array<string | null | undefined>, message: { kind: string; title: string; body: string }) {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return;
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, editionId, ...message })) });
}

export async function usersBy(db: PrismaClient, where: { editionId: string; role?: string; teamId?: string; classroomId?: string }) {
  const rows = await db.editionAssignment.findMany({
    where: { ...where, role: where.role as never, active: true, volunteer: { user: { is: { active: true } } } },
    select: { volunteer: { select: { user: { select: { id: true } } } } },
  });
  return rows.flatMap((row) => row.volunteer.user ? [row.volunteer.user.id] : []);
}
