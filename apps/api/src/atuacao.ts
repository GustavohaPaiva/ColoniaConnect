import { effectiveReach, type PermissionId } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { Scope } from "./access.js";
import { allowsClassroom, allowsTeam, linkOf } from "./alcance.js";

export type DestinoAtuacao = {
  volunteerId: string;
  name: string;
  phone: string | null;
  role: string;
  classroomId: string | null;
  classroomName: string | null;
  teamId: string | null;
  teamName: string | null;
  account: { id: string; username: string; active: boolean; mustChangePassword: boolean } | null;
};

const usuarioSelect = { id: true, username: true, active: true, mustChangePassword: true } as const;

function contaDe(user: DestinoAtuacao["account"]) {
  return user;
}

/** Participações ativas são a lista oficial. O vínculo antigo só entra para quem ainda não tem participação nem acesso nesta edição. */
export async function rosterDaEdicao(db: PrismaClient, editionId: string): Promise<DestinoAtuacao[]> {
  const participacoes = db.participation?.findMany ? await db.participation.findMany({
    where: { editionId, active: true },
    include: {
      volunteer: { select: { id: true, fullName: true, phone: true, user: { select: usuarioSelect } } },
      classroom: { select: { name: true } },
      team: { select: { name: true } },
    },
  }) : [];
  const comParticipacao = new Set(participacoes.map((item) => item.volunteerId));
  const acessos = db.editionAccess?.findMany ? await db.editionAccess.findMany({
    where: { editionId },
    select: { volunteerId: true },
  }) : [];
  const comAcesso = new Set(acessos.map((item) => item.volunteerId));
  const excluidos = new Set([...comParticipacao, ...comAcesso]);
  const atribuicoes = await db.editionAssignment.findMany({
    where: { editionId, active: true, ...(excluidos.size ? { volunteerId: { notIn: [...excluidos] } } : {}) },
    include: {
      volunteer: { select: { id: true, fullName: true, phone: true, user: { select: usuarioSelect } } },
      classroom: { select: { name: true } },
      team: { select: { name: true } },
    },
  });
  const destinos: DestinoAtuacao[] = [
    ...participacoes.map((item) => ({
      volunteerId: item.volunteerId,
      name: item.volunteer.fullName,
      phone: item.volunteer.phone,
      role: item.participationFunction,
      classroomId: item.classroomId,
      classroomName: item.classroom?.name ?? null,
      teamId: item.teamId,
      teamName: item.team?.name ?? null,
      account: contaDe(item.volunteer.user),
    })),
    ...atribuicoes.map((item) => ({
      volunteerId: item.volunteerId,
      name: item.volunteer.fullName,
      phone: item.volunteer.phone,
      role: item.role,
      classroomId: item.classroomId,
      classroomName: item.classroom?.name ?? null,
      teamId: item.teamId,
      teamName: item.team?.name ?? null,
      account: contaDe(item.volunteer.user),
    })),
  ];
  destinos.sort((esquerda, direita) => esquerda.name.localeCompare(direita.name, "pt-BR")
    || (esquerda.teamName ?? esquerda.classroomName ?? "").localeCompare(direita.teamName ?? direita.classroomName ?? "", "pt-BR")
    || esquerda.volunteerId.localeCompare(direita.volunteerId));
  return destinos;
}

export function destinoVisivel(scope: Scope, permission: PermissionId, destino: { classroomId: string | null; teamId: string | null }) {
  if (!destino.classroomId && !destino.teamId) {
    const grant = scope.grants.find((item) => item.permission === permission);
    if (!grant) return false;
    const reach = effectiveReach(grant, linkOf(scope));
    return reach.classrooms === "all" || reach.teams === "all";
  }
  if (destino.classroomId && allowsClassroom(scope, permission, destino.classroomId)) return true;
  return Boolean(destino.teamId && allowsTeam(scope, permission, destino.teamId));
}

export function podeRegistrarPessoa(scope: Scope, permission: PermissionId, destinos: readonly DestinoAtuacao[], volunteerId: string) {
  return destinos.some((destino) => destino.volunteerId === volunteerId && destinoVisivel(scope, permission, destino));
}

export function pessoaNoDestino(
  destinos: readonly DestinoAtuacao[],
  volunteerId: string,
  alvo: { classroomId: string | null; teamId: string | null },
) {
  return destinos.some((destino) => destino.volunteerId === volunteerId && (
    (alvo.classroomId !== null && destino.classroomId === alvo.classroomId)
    || (alvo.teamId !== null && destino.teamId === alvo.teamId)
  ));
}

export function resumirPresenca(destinos: readonly DestinoAtuacao[], marks: readonly { volunteerId: string; status: string }[]) {
  const pessoas = new Set(destinos.map((destino) => destino.volunteerId));
  const marcadas = new Map<string, string>();
  for (const mark of marks) {
    if (pessoas.has(mark.volunteerId)) marcadas.set(mark.volunteerId, mark.status);
  }
  let staffPresent = 0;
  for (const status of marcadas.values()) if (status === "PRESENT") staffPresent += 1;
  return { staffPresent, staffUnmarked: pessoas.size - marcadas.size };
}

export async function voluntariosDistintos(db: PrismaClient, editionId: string, classroomIds: "all" | readonly string[]) {
  const roster = await rosterDaEdicao(db, editionId);
  const destinos = classroomIds === "all"
    ? roster
    : roster.filter((item) => item.classroomId !== null && classroomIds.includes(item.classroomId));
  return new Set(destinos.map((item) => item.volunteerId));
}
