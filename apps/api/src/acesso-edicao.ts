import { coordinationGrants, isoDate, type PermissionGrant, type ViewerEdition } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { EditionStatus, Role } from "./generated/enums.js";
import { grantsExplicitas } from "./concessoes.js";

type Edicao = {
  id: string;
  status: EditionStatus;
  name: string;
  year: number;
  startDate: Date;
  endDate: Date;
  ageReferenceDate: Date;
};

export type EntradaAcesso = {
  role: Role;
  viewerRole: string;
  classroomId: string | null;
  teamId: string | null;
  classroomIds: string[];
  teamIds: string[];
  grants: PermissionGrant[];
  edition: Edicao;
  explicita: boolean;
};

async function destinos(db: PrismaClient, editionId: string, volunteerId: string) {
  if (!db.participation?.findMany) return { classroomIds: [] as string[], teamIds: [] as string[] };
  const rows = await db.participation.findMany({
    where: { editionId, volunteerId, active: true },
    select: { classroomId: true, teamId: true },
  });
  return {
    classroomIds: [...new Set(rows.flatMap((row) => row.classroomId ? [row.classroomId] : []))],
    teamIds: [...new Set(rows.flatMap((row) => row.teamId ? [row.teamId] : []))],
  };
}

/** Acesso efetivo desta edição. Sem linha ativa, não há autorização — o vínculo antigo não concede acesso. */
export async function resolverAcesso(db: PrismaClient, volunteerId: string, editionId: string): Promise<EntradaAcesso | null> {
  const acesso = db.editionAccess?.findUnique
    ? await db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId } } })
    : null;
  if (!acesso?.active) return null;
  const edition = await db.edition.findUnique({ where: { id: editionId } });
  if (!edition) return null;
  const coordenacao = acesso.kind === "COORDINATION";
  const alcance = await destinos(db, editionId, volunteerId);
  const grants = coordenacao ? coordinationGrants() : await grantsExplicitas(db, editionId, volunteerId);
  return {
    role: coordenacao ? "COORDINATION" : "MONITOR",
    viewerRole: coordenacao ? "COORDINATION" : "OPERATIONAL",
    classroomId: alcance.classroomIds[0] ?? null,
    teamId: alcance.teamIds[0] ?? null,
    classroomIds: alcance.classroomIds,
    teamIds: alcance.teamIds,
    grants,
    edition,
    explicita: true,
  };
}

async function nomes(db: PrismaClient, classroomId: string | null, teamId: string | null) {
  const [turma, equipe] = await Promise.all([
    classroomId ? db.classroom.findUnique({ where: { id: classroomId }, select: { name: true } }) : null,
    teamId ? db.team.findUnique({ where: { id: teamId }, select: { name: true } }) : null,
  ]);
  return { classroomName: turma?.name ?? null, teamName: equipe?.name ?? null };
}

function entraNaSelecao(status: EditionStatus, kind: string) {
  if (status === "CLOSED") return false;
  return status === "ACTIVE" || kind === "COORDINATION";
}

export async function edicoesVisiveis(db: PrismaClient, volunteerId: string): Promise<ViewerEdition[]> {
  const acessos = db.editionAccess?.findMany ? await db.editionAccess.findMany({
    where: { volunteerId, active: true },
    include: { edition: true },
  }) : [];
  const ids = acessos.filter((acesso) => entraNaSelecao(acesso.edition.status, acesso.kind)).map((acesso) => acesso.editionId);
  const edicoes: ViewerEdition[] = [];
  for (const editionId of ids) {
    const entrada = await resolverAcesso(db, volunteerId, editionId);
    if (!entrada) continue;
    const rotulos = await nomes(db, entrada.classroomId, entrada.teamId);
    const dias = await db.editionOperatingDay.findMany({
      where: { editionId },
      select: { date: true },
      orderBy: { date: "asc" },
    });
    edicoes.push({
      id: entrada.edition.id,
      name: entrada.edition.name,
      year: entrada.edition.year,
      role: entrada.viewerRole,
      status: entrada.edition.status,
      readOnly: entrada.edition.status === "CLOSED",
      classroomId: entrada.classroomId,
      teamId: entrada.teamId,
      classroomName: rotulos.classroomName,
      teamName: rotulos.teamName,
      ageReferenceDate: isoDate(entrada.edition.ageReferenceDate),
      startDate: isoDate(entrada.edition.startDate),
      endDate: isoDate(entrada.edition.endDate),
      operatingDays: dias.map((dia) => isoDate(dia.date)),
      permissions: entrada.grants,
    });
  }
  return edicoes.sort((esquerda, direita) => direita.year - esquerda.year || esquerda.id.localeCompare(direita.id));
}
