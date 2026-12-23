import type { PermissionGrant, PermissionId } from "@colonia/shared";
import { coordinationGrants, isPermissionId, legacyGrants } from "@colonia/shared";
import { Prisma, type PrismaClient } from "./generated/client.js";
import { bancoReal, temConsulta } from "./banco-real.js";
import { contextoPedido } from "./pedido.js";

type Db = PrismaClient | Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

const scopeToDatabase = { own: "OWN", classrooms: "CLASSROOMS", teams: "TEAMS", all: "ALL" } as const;

type PermissionRow = {
  permission: string;
  scopeKind: "OWN" | "CLASSROOMS" | "TEAMS" | "ALL";
  classrooms: Array<{ classroomId: string }>;
  teams: Array<{ teamId: string }>;
};

const scopeFromDatabase = {
  OWN: "own",
  CLASSROOMS: "classrooms",
  TEAMS: "teams",
  ALL: "all",
} as const;

type PermissionDelegate = {
  findMany: (args: unknown) => Promise<PermissionRow[]>;
};

export function permissionDelegate(db: PrismaClient) {
  return (db as PrismaClient & { editionPermission?: PermissionDelegate }).editionPermission;
}

/** Só a ausência da tabela nova autoriza a matriz antiga. Outro P2021, coluna ou falha de conexão não amplia acesso. */
export function erroDeTabelaDePermissoesAusente(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "P2021") return false;
  const meta = "meta" in error && error.meta && typeof error.meta === "object" ? error.meta as Record<string, unknown> : {};
  const texto = `${meta.table ?? ""} ${meta.modelName ?? ""} ${"message" in error ? error.message : ""}`.toLowerCase();
  if (texto.includes("classroom") || texto.includes("team")) return false;
  return texto.includes("edition_permissions") || texto.includes("editionpermission");
}

export async function tabelaDePermissoesAusente(db: PrismaClient, error: unknown) {
  if (!erroDeTabelaDePermissoesAusente(error)) return false;
  try {
    const rows = await db.$queryRaw<Array<{ regclass: string | null }>>`
      SELECT to_regclass('colonia.edition_permissions')::text AS regclass`;
    return !rows[0]?.regclass;
  } catch {
    return false;
  }
}

function concessoesDasLinhas(rows: PermissionRow[]): PermissionGrant[] {
  return rows.flatMap((row) => {
    if (!isPermissionId(row.permission)) return [];
    return [{
      permission: row.permission,
      scope: scopeFromDatabase[row.scopeKind],
      classroomIds: row.classrooms.map((item) => item.classroomId),
      teamIds: row.teams.map((item) => item.teamId),
    }];
  });
}

const includePermissoes = {
  classrooms: { select: { classroomId: true } },
  teams: { select: { teamId: true } },
};

type PermissaoSql = {
  edition_id: string;
  permission: string;
  scope_kind: "OWN" | "CLASSROOMS" | "TEAMS" | "ALL";
  classroom_ids: string[] | null;
  team_ids: string[] | null;
};

function consultaSqlDisponivel(db: PrismaClient) {
  return bancoReal(db);
}

function concessoesDasLinhasSql(rows: PermissaoSql[]): PermissionGrant[] {
  return rows.flatMap((row) => {
    if (!isPermissionId(row.permission)) return [];
    return [{
      permission: row.permission,
      scope: scopeFromDatabase[row.scope_kind],
      classroomIds: row.classroom_ids ?? [],
      teamIds: row.team_ids ?? [],
    }];
  });
}

async function grantsSql(db: PrismaClient, volunteerId: string, editionIds: readonly string[]) {
  if (!editionIds.length) return [] as PermissaoSql[];
  return db.$queryRaw<PermissaoSql[]>`
    SELECT p.edition_id::text AS edition_id,
      p.permission,
      p.scope_kind::text AS scope_kind,
      COALESCE(array_agg(DISTINCT c.classroom_id::text) FILTER (WHERE c.classroom_id IS NOT NULL), ARRAY[]::text[]) AS classroom_ids,
      COALESCE(array_agg(DISTINCT t.team_id::text) FILTER (WHERE t.team_id IS NOT NULL), ARRAY[]::text[]) AS team_ids
    FROM colonia.edition_permissions p
    LEFT JOIN colonia.edition_permission_classrooms c ON c.permission_id = p.id
    LEFT JOIN colonia.edition_permission_teams t ON t.permission_id = p.id
    WHERE p.volunteer_id = ${volunteerId}::uuid
      AND p.edition_id IN (${Prisma.join(editionIds.map((id) => Prisma.sql`${id}::uuid`))})
    GROUP BY p.id, p.edition_id, p.permission, p.scope_kind
  `;
}

/** Permissões gravadas na edição. Falha de consulta interrompe o pedido e não restaura a matriz antiga. */
export async function grantsExplicitas(db: PrismaClient, editionId: string, volunteerId: string): Promise<PermissionGrant[]> {
  if (consultaSqlDisponivel(db) && temConsulta(permissionDelegate(db), "findMany")) {
    return concessoesDasLinhasSql(await grantsSql(db, volunteerId, [editionId]));
  }
  const delegate = permissionDelegate(db);
  if (!delegate?.findMany) return [];
  const rows = await delegate.findMany({
    where: { editionId, volunteerId },
    include: includePermissoes,
  });
  return concessoesDasLinhas(rows);
}

/** Permissões de várias edições numa consulta. Sem tabela, devolve mapa vazio como a leitura unitária. */
export async function grantsExplicitasEmLote(db: PrismaClient, volunteerId: string, editionIds: readonly string[]) {
  const mapa = new Map<string, PermissionGrant[]>();
  for (const editionId of editionIds) mapa.set(editionId, []);
  if (!editionIds.length) return mapa;
  if (consultaSqlDisponivel(db) && temConsulta(permissionDelegate(db), "findMany")) {
    for (const row of await grantsSql(db, volunteerId, editionIds)) {
      const lista = mapa.get(row.edition_id) ?? [];
      lista.push(...concessoesDasLinhasSql([row]));
      mapa.set(row.edition_id, lista);
    }
    return mapa;
  }
  const delegate = permissionDelegate(db);
  if (!delegate?.findMany) return mapa;
  const rows = await delegate.findMany({
    where: { volunteerId, editionId: { in: [...editionIds] } },
    include: includePermissoes,
  }) as Array<PermissionRow & { editionId?: string }>;
  for (const row of rows) {
    const editionId = row.editionId ?? editionIds[0]!;
    const lista = mapa.get(editionId) ?? [];
    lista.push(...concessoesDasLinhas([row]));
    mapa.set(editionId, lista);
  }
  return mapa;
}

/** Leitura histórica. Ausência ou falha da consulta não devolve a matriz antiga. */
export async function grantsForAssignment(
  db: PrismaClient,
  assignment: { role: string; editionId: string; volunteerId: string },
): Promise<PermissionGrant[]> {
  if (assignment.role === "COORDINATION") return coordinationGrants();
  return grantsExplicitas(db, assignment.editionId, assignment.volunteerId);
}

/** Acesso de coordenação ainda ativo em alguma edição. O cargo permanente da conta não conta. */
export async function temVinculoDeCoordenacao(db: PrismaClient, volunteerId: string) {
  if (!db.editionAccess?.findFirst) return false;
  const acesso = await db.editionAccess.findFirst({
    where: { volunteerId, kind: "COORDINATION", active: true },
    select: { editionId: true },
  });
  return Boolean(acesso);
}

/** Cargo permanente da conta, ou acesso de coordenação ainda ativo em alguma edição. */
export async function ehCoordenacaoAtiva(db: PrismaClient, volunteerId: string) {
  const pedido = contextoPedido();
  if (pedido?.actor?.volunteerId === volunteerId && pedido.coordenacaoAtiva !== undefined) {
    return pedido.coordenacaoAtiva;
  }
  let ativa = false;
  if (pedido?.actor?.volunteerId === volunteerId && pedido.actor.generalCoordination) {
    ativa = true;
  } else if (db.user?.findUnique) {
    const conta = await db.user.findUnique({
      where: { volunteerId },
      select: { generalCoordination: true, active: true },
    });
    ativa = Boolean(conta?.active && conta.generalCoordination);
  }
  if (!ativa) ativa = await temVinculoDeCoordenacao(db, volunteerId);
  if (pedido?.actor?.volunteerId === volunteerId) pedido.coordenacaoAtiva = ativa;
  return ativa;
}

export async function salvarConcessoes(
  db: Db,
  editionId: string,
  volunteerId: string,
  grants: readonly PermissionGrant[],
  actorId?: string | null,
) {
  await db.editionPermission.deleteMany({ where: { editionId, volunteerId } });
  for (const grant of grants) {
    await db.editionPermission.create({
      data: {
        editionId,
        volunteerId,
        permission: grant.permission,
        scopeKind: scopeToDatabase[grant.scope],
        ...(actorId ? { updatedById: actorId } : {}),
        ...(grant.classroomIds.length ? { classrooms: { create: grant.classroomIds.map((classroomId) => ({ classroomId })) } } : {}),
        ...(grant.teamIds.length ? { teams: { create: grant.teamIds.map((teamId) => ({ teamId })) } } : {}),
      },
    });
  }
}

/** Reproduz, para um vínculo criado depois da migração em teste ou carga local, o acesso que a migração teria copiado. */
export async function gravarConcessoesDoPapel(db: PrismaClient, editionId: string, volunteerId: string, role: string) {
  if (role === "COORDINATION" || !permissionDelegate(db)?.findMany) return;
  await salvarConcessoes(db, editionId, volunteerId, legacyGrants(role));
}

export async function edicoesComPermissao(db: PrismaClient, volunteerId: string, permission: PermissionId): Promise<string[] | "todas"> {
  if (await ehCoordenacaoAtiva(db, volunteerId)) return "todas";
  const ids = new Set<string>();
  const acessos = db.editionAccess?.findMany ? await db.editionAccess.findMany({
    where: { volunteerId },
    select: { editionId: true, active: true, kind: true },
  }) : [];
  const operacionais = acessos.filter((acesso) => acesso.active && acesso.kind !== "COORDINATION").map((acesso) => acesso.editionId);
  const grantsPorEdicao = await grantsExplicitasEmLote(db, volunteerId, operacionais);
  for (const acesso of acessos) {
    if (!acesso.active) continue;
    const grants = acesso.kind === "COORDINATION" ? coordinationGrants() : (grantsPorEdicao.get(acesso.editionId) ?? []);
    if (grants.some((grant) => grant.permission === permission)) ids.add(acesso.editionId);
  }
  return [...ids];
}

export async function hasGrantOnAnyEdition(db: PrismaClient, volunteerId: string, permission: PermissionId) {
  const edicoes = await edicoesComPermissao(db, volunteerId, permission);
  return edicoes === "todas" || edicoes.length > 0;
}

async function coordenadoresAtivos(db: PrismaClient) {
  const ids = new Set<string>();
  if (db.user?.findMany) {
    const contas = await db.user.findMany({
      where: { active: true, generalCoordination: true },
      select: { volunteerId: true },
    });
    for (const conta of contas) ids.add(conta.volunteerId);
  }
  if (db.editionAccess?.findMany) {
    const acessos = await db.editionAccess.findMany({
      where: { kind: "COORDINATION", active: true },
      select: { volunteerId: true },
    });
    for (const acesso of acessos) ids.add(acesso.volunteerId);
  }
  return [...ids];
}

async function marcarCoordenacaoGeral(db: PrismaClient, volunteerId: string) {
  if (!db.user?.updateMany) return;
  await db.user.updateMany({ where: { volunteerId, active: true }, data: { generalCoordination: true } });
}

/** Cria o acesso de coordenação. Acesso revogado permanece revogado. */
async function gravarAcessoCoordenacao(db: PrismaClient, editionId: string, volunteerId: string) {
  if (!db.editionAccess?.findUnique || !db.editionAccess?.create) return false;
  const existente = await db.editionAccess.findUnique({
    where: { editionId_volunteerId: { editionId, volunteerId } },
    select: { active: true, kind: true },
  });
  if (existente && !existente.active) return false;
  if (!existente) {
    await db.editionAccess.create({ data: { editionId, volunteerId, kind: "COORDINATION", active: true } });
  } else if (existente.kind !== "COORDINATION" && db.editionAccess.update) {
    await db.editionAccess.update({
      where: { editionId_volunteerId: { editionId, volunteerId } },
      data: { kind: "COORDINATION" },
    });
  }
  await marcarCoordenacaoGeral(db, volunteerId);
  return true;
}

function funcaoDaParticipacao(role: string) {
  if (role === "MONITOR") return "MONITOR" as const;
  if (role === "CLASS_COORDINATOR" || role === "KITCHEN" || role === "PURCHASING" || role === "RECREATION") return "COORDINATOR" as const;
  return null;
}

/** Garante o acesso oficial de um papel. Não reativa linha revogada e não grava permissões. */
export async function concederAcessoDePapel(
  db: PrismaClient,
  editionId: string,
  volunteerId: string,
  role: string,
  destino: { classroomId?: string | null; teamId?: string | null } = {},
) {
  const kind = role === "COORDINATION" ? "COORDINATION" as const : "OPERATIONAL" as const;
  let ativo = true;
  if (db.editionAccess?.findUnique && db.editionAccess.create) {
    const existente = await db.editionAccess.findUnique({
      where: { editionId_volunteerId: { editionId, volunteerId } },
      select: { active: true, kind: true },
    });
    if (!existente) {
      await db.editionAccess.create({ data: { editionId, volunteerId, kind, active: true } });
    } else if (!existente.active) {
      ativo = false;
    } else if (kind === "COORDINATION" && existente.kind !== "COORDINATION" && db.editionAccess.update) {
      await db.editionAccess.update({
        where: { editionId_volunteerId: { editionId, volunteerId } },
        data: { kind: "COORDINATION" },
      });
    }
  }
  if (ativo && kind === "COORDINATION") await marcarCoordenacaoGeral(db, volunteerId);
  const funcao = funcaoDaParticipacao(role);
  const classroomId = destino.classroomId ?? null;
  const teamId = classroomId ? null : destino.teamId ?? null;
  if (ativo && funcao && (classroomId || teamId) && db.participation?.findFirst && db.participation.create) {
    const existente = await db.participation.findFirst({
      where: { editionId, volunteerId, classroomId, teamId, active: true },
    });
    if (!existente) {
      await db.participation.create({
        data: {
          editionId,
          volunteerId,
          participationFunction: funcao,
          ...(classroomId ? { classroomId } : {}),
          ...(teamId ? { teamId } : {}),
          active: true,
        },
      });
    }
  }
  return ativo;
}

/** A nova edição recebe só o acesso da coordenação geral. Participação e permissão operacional não são copiadas. */
export async function prepararCoordenacaoDaNovaEdicao(db: PrismaClient, editionId: string, actorVolunteerId: string) {
  const ids = new Set(await coordenadoresAtivos(db));
  if (await ehCoordenacaoAtiva(db, actorVolunteerId)) ids.add(actorVolunteerId);
  if (!ids.size) return false;
  let gravou = false;
  for (const volunteerId of ids) {
    if (await gravarAcessoCoordenacao(db, editionId, volunteerId)) gravou = true;
  }
  return gravou;
}
