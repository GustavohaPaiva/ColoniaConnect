import { coordinationGrants, isoDate, type PermissionGrant, type ViewerEdition } from "@colonia/shared";
import { Prisma, type PrismaClient } from "./generated/client.js";
import type { EditionStatus, Role } from "./generated/enums.js";
import { bancoReal, temConsulta } from "./banco-real.js";
import { grantsExplicitas, grantsExplicitasEmLote } from "./concessoes.js";
import { chaveAcesso, contextoPedido } from "./pedido.js";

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

const edicaoSelect = {
  id: true,
  status: true,
  name: true,
  year: true,
  startDate: true,
  endDate: true,
  ageReferenceDate: true,
} as const;

function consultaSqlDisponivel(db: PrismaClient) {
  return bancoReal(db);
}

function listaUnica(valores: Array<string | null | undefined>) {
  return [...new Set(valores.flatMap((valor) => valor ? [valor] : []))];
}

async function destinos(db: PrismaClient, editionId: string, volunteerId: string) {
  if (!db.participation?.findMany) return { classroomIds: [] as string[], teamIds: [] as string[], classroomName: null as string | null, teamName: null as string | null };
  const rows = await db.participation.findMany({
    where: { editionId, volunteerId, active: true },
    select: { classroomId: true, teamId: true },
  });
  return {
    classroomIds: listaUnica(rows.map((row) => row.classroomId)),
    teamIds: listaUnica(rows.map((row) => row.teamId)),
    classroomName: null as string | null,
    teamName: null as string | null,
  };
}

function montarEntrada(
  kind: string,
  edition: Edicao,
  alcance: { classroomIds: string[]; teamIds: string[] },
  grants: PermissionGrant[],
): EntradaAcesso {
  const coordenacao = kind === "COORDINATION";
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

type AcessoSql = {
  edition_id: string;
  kind: string;
  active: boolean;
  id: string;
  status: EditionStatus;
  name: string;
  year: number;
  start_date: Date;
  end_date: Date;
  age_reference_date: Date;
};

type ParticipacaoSql = {
  edition_id: string;
  classroom_id: string | null;
  team_id: string | null;
  classroom_name: string | null;
  team_name: string | null;
};

function edicaoDaLinha(row: AcessoSql): Edicao {
  return {
    id: row.id,
    status: row.status,
    name: row.name,
    year: row.year,
    startDate: row.start_date,
    endDate: row.end_date,
    ageReferenceDate: row.age_reference_date,
  };
}

async function acessosSql(db: PrismaClient, volunteerId: string, editionIds?: readonly string[]) {
  if (editionIds && !editionIds.length) return [] as AcessoSql[];
  const filtroEdicao = editionIds
    ? Prisma.sql`AND a.edition_id IN (${Prisma.join(editionIds.map((id) => Prisma.sql`${id}::uuid`))})`
    : Prisma.empty;
  return db.$queryRaw<AcessoSql[]>`
    SELECT a.edition_id::text AS edition_id,
      a.kind::text AS kind,
      a.active,
      e.id::text AS id,
      e.status::text AS status,
      e.name,
      e.year,
      e.start_date,
      e.end_date,
      e.age_reference_date
    FROM colonia.edition_access a
    INNER JOIN colonia.editions e ON e.id = a.edition_id
    WHERE a.volunteer_id = ${volunteerId}::uuid
      ${filtroEdicao}
  `;
}

async function participacoesSql(db: PrismaClient, volunteerId: string, editionIds: readonly string[]) {
  if (!editionIds.length) return [] as ParticipacaoSql[];
  return db.$queryRaw<ParticipacaoSql[]>`
    SELECT p.edition_id::text AS edition_id,
      p.classroom_id::text AS classroom_id,
      p.team_id::text AS team_id,
      c.name AS classroom_name,
      t.name AS team_name
    FROM colonia.participations p
    LEFT JOIN colonia.classrooms c ON c.id = p.classroom_id
    LEFT JOIN colonia.teams t ON t.id = p.team_id
    WHERE p.volunteer_id = ${volunteerId}::uuid
      AND p.active
      AND p.edition_id IN (${Prisma.join(editionIds.map((id) => Prisma.sql`${id}::uuid`))})
  `;
}

function alcancesPorEdicao(rows: ParticipacaoSql[]) {
  const mapa = new Map<string, { classroomIds: string[]; teamIds: string[]; classroomNames: Map<string, string>; teamNames: Map<string, string> }>();
  for (const row of rows) {
    const atual = mapa.get(row.edition_id) ?? {
      classroomIds: [],
      teamIds: [],
      classroomNames: new Map<string, string>(),
      teamNames: new Map<string, string>(),
    };
    if (row.classroom_id && !atual.classroomIds.includes(row.classroom_id)) atual.classroomIds.push(row.classroom_id);
    if (row.team_id && !atual.teamIds.includes(row.team_id)) atual.teamIds.push(row.team_id);
    if (row.classroom_id && row.classroom_name) atual.classroomNames.set(row.classroom_id, row.classroom_name);
    if (row.team_id && row.team_name) atual.teamNames.set(row.team_id, row.team_name);
    mapa.set(row.edition_id, atual);
  }
  return mapa;
}

/** Acesso efetivo desta edição. Sem linha ativa, não há autorização — o vínculo antigo não concede acesso. */
export async function resolverAcesso(db: PrismaClient, volunteerId: string, editionId: string): Promise<EntradaAcesso | null> {
  const pedido = contextoPedido();
  const chave = chaveAcesso(volunteerId, editionId);
  if (pedido?.acessos.has(chave)) return pedido.acessos.get(chave) ?? null;

  let entrada: EntradaAcesso | null = null;
  if (consultaSqlDisponivel(db) && temConsulta(db.editionAccess, "findUnique")) {
    const lote = await resolverAcessos(db, volunteerId, [editionId]);
    entrada = lote.get(editionId) ?? null;
  } else {
    const acesso = db.editionAccess?.findUnique
      ? await db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId } } })
      : null;
    if (acesso?.active) {
      const edition = ("edition" in acesso && acesso.edition ? acesso.edition : null) as Edicao | null
        ?? await db.edition.findUnique({ where: { id: editionId } });
      if (edition) {
        const coordenacao = acesso.kind === "COORDINATION";
        const alcance = await destinos(db, editionId, volunteerId);
        const grants = coordenacao ? coordinationGrants() : await grantsExplicitas(db, editionId, volunteerId);
        entrada = montarEntrada(acesso.kind, edition, alcance, grants);
      }
    }
  }
  pedido?.acessos.set(chave, entrada);
  return entrada;
}

/** Resolve o acesso de várias edições de uma vez, ainda recusando linha inativa ou ausente. */
export async function resolverAcessos(db: PrismaClient, volunteerId: string, editionIds: readonly string[]) {
  const mapa = new Map<string, EntradaAcesso | null>();
  const pendentes: string[] = [];
  const pedido = contextoPedido();
  for (const editionId of editionIds) {
    const chave = chaveAcesso(volunteerId, editionId);
    if (pedido?.acessos.has(chave)) {
      mapa.set(editionId, pedido.acessos.get(chave) ?? null);
    } else if (!pendentes.includes(editionId)) {
      pendentes.push(editionId);
    }
  }
  if (!pendentes.length) return mapa;

  if (consultaSqlDisponivel(db) && temConsulta(db.editionAccess, "findUnique")) {
    const [acessos, participacoes] = await Promise.all([
      acessosSql(db, volunteerId, pendentes),
      participacoesSql(db, volunteerId, pendentes),
    ]);
    const alcances = alcancesPorEdicao(participacoes);
    const operacionais = acessos.filter((acesso) => acesso.active && acesso.kind !== "COORDINATION").map((acesso) => acesso.edition_id);
    const grantsPorEdicao = await grantsExplicitasEmLote(db, volunteerId, operacionais);
    const porEdicao = new Map(acessos.map((acesso) => [acesso.edition_id, acesso]));
    for (const editionId of pendentes) {
      const acesso = porEdicao.get(editionId);
      let entrada: EntradaAcesso | null = null;
      if (acesso?.active) {
        const alcance = alcances.get(editionId) ?? { classroomIds: [], teamIds: [] };
        const grants = acesso.kind === "COORDINATION" ? coordinationGrants() : (grantsPorEdicao.get(editionId) ?? []);
        entrada = montarEntrada(acesso.kind, edicaoDaLinha(acesso), alcance, grants);
      }
      mapa.set(editionId, entrada);
      pedido?.acessos.set(chaveAcesso(volunteerId, editionId), entrada);
    }
    return mapa;
  }

  for (const editionId of pendentes) {
    const entrada = await resolverAcesso(db, volunteerId, editionId);
    mapa.set(editionId, entrada);
  }
  return mapa;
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

async function diasPorEdicao(db: PrismaClient, editionIds: readonly string[]) {
  const mapa = new Map<string, string[]>();
  for (const editionId of editionIds) mapa.set(editionId, []);
  if (!editionIds.length || !db.editionOperatingDay?.findMany) return mapa;
  const dias = await db.editionOperatingDay.findMany({
    where: { editionId: { in: [...editionIds] } },
    select: { editionId: true, date: true },
    orderBy: { date: "asc" },
  });
  for (const dia of dias) {
    const lista = mapa.get(dia.editionId) ?? [];
    lista.push(isoDate(dia.date));
    mapa.set(dia.editionId, lista);
  }
  return mapa;
}

export async function edicoesVisiveis(db: PrismaClient, volunteerId: string): Promise<ViewerEdition[]> {
  if (consultaSqlDisponivel(db) && temConsulta(db.editionAccess, "findMany")) {
    const acessos = (await acessosSql(db, volunteerId)).filter((acesso) => acesso.active && entraNaSelecao(acesso.status, acesso.kind));
    const ids = acessos.map((acesso) => acesso.edition_id);
    const [participacoes, dias, grantsPorEdicao] = await Promise.all([
      participacoesSql(db, volunteerId, ids),
      diasPorEdicao(db, ids),
      grantsExplicitasEmLote(db, volunteerId, acessos.filter((acesso) => acesso.kind !== "COORDINATION").map((acesso) => acesso.edition_id)),
    ]);
    const alcances = alcancesPorEdicao(participacoes);
    const pedido = contextoPedido();
    const edicoes = acessos.map((acesso) => {
      const alcance = alcances.get(acesso.edition_id) ?? { classroomIds: [], teamIds: [], classroomNames: new Map<string, string>(), teamNames: new Map<string, string>() };
      const grants = acesso.kind === "COORDINATION" ? coordinationGrants() : (grantsPorEdicao.get(acesso.edition_id) ?? []);
      const entrada = montarEntrada(acesso.kind, edicaoDaLinha(acesso), alcance, grants);
      pedido?.acessos.set(chaveAcesso(volunteerId, acesso.edition_id), entrada);
      return {
        id: entrada.edition.id,
        name: entrada.edition.name,
        year: entrada.edition.year,
        role: entrada.viewerRole,
        status: entrada.edition.status,
        readOnly: entrada.edition.status === "CLOSED",
        classroomId: entrada.classroomId,
        teamId: entrada.teamId,
        classroomName: entrada.classroomId ? alcance.classroomNames.get(entrada.classroomId) ?? null : null,
        teamName: entrada.teamId ? alcance.teamNames.get(entrada.teamId) ?? null : null,
        ageReferenceDate: isoDate(entrada.edition.ageReferenceDate),
        startDate: isoDate(entrada.edition.startDate),
        endDate: isoDate(entrada.edition.endDate),
        operatingDays: dias.get(acesso.edition_id) ?? [],
        permissions: entrada.grants,
      } satisfies ViewerEdition;
    });
    return edicoes.sort((esquerda, direita) => direita.year - esquerda.year || esquerda.id.localeCompare(direita.id));
  }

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
