import type { PrismaClient } from "./generated/client.js";
import { tabelaDePermissoesAusente } from "./concessoes.js";

export async function notifyUsers(db: PrismaClient, editionId: string, userIds: Array<string | null | undefined>, message: { kind: string; title: string; body: string }) {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (!ids.length) return;
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, editionId, ...message })) });
}

export async function usersBy(db: PrismaClient, where: { editionId: string; role?: string; teamId?: string; classroomId?: string }) {
  const ids = new Set<string>();
  if (where.role === "COORDINATION" && db.editionAccess?.findMany) {
    const acessos = await db.editionAccess.findMany({
      where: { editionId: where.editionId, kind: "COORDINATION", active: true, volunteer: { user: { is: { active: true } } } },
      select: { volunteer: { select: { user: { select: { id: true } } } } },
    });
    for (const acesso of acessos) if (acesso.volunteer.user) ids.add(acesso.volunteer.user.id);
  }
  if (db.participation?.findMany && (where.teamId || where.classroomId)) {
    const participacoes = await db.participation.findMany({
      where: {
        editionId: where.editionId,
        active: true,
        ...(where.teamId ? { teamId: where.teamId } : {}),
        ...(where.classroomId ? { classroomId: where.classroomId } : {}),
        volunteer: { user: { is: { active: true } } },
      },
      select: { volunteer: { select: { user: { select: { id: true } } } } },
    });
    for (const participacao of participacoes) if (participacao.volunteer.user) ids.add(participacao.volunteer.user.id);
  }
  return [...ids];
}

/** Quem recebeu a ação nesta edição. Sem acesso ativo, não há aviso. */
export async function usersWithGrant(db: PrismaClient, editionId: string, permission: string) {
  const delegate = (db as PrismaClient & {
    editionPermission?: {
      findMany: (args: unknown) => Promise<Array<{
        volunteer: {
          user: { id: string } | null;
          editionAccess?: Array<{ active: boolean }>;
        };
      }>>;
    };
  }).editionPermission;
  if (!delegate?.findMany) return [];
  try {
    const rows = await delegate.findMany({
      where: { editionId, permission, volunteer: { user: { is: { active: true } } } },
      select: {
        volunteer: {
          select: {
            user: { select: { id: true } },
            editionAccess: { where: { editionId }, select: { active: true } },
          },
        },
      },
    });
    return rows.flatMap((row) => {
      const acesso = row.volunteer.editionAccess ?? [];
      if (!acesso.some((item) => item.active)) return [];
      return row.volunteer.user ? [row.volunteer.user.id] : [];
    });
  } catch (error) {
    if (await tabelaDePermissoesAusente(db, error)) return [];
    throw error;
  }
}
