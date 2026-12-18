import { coordinatorRoles } from "./permissions.js";

/** Funções de uma participação. A coordenação geral não é uma delas. */
export const participationFunctions = ["COORDINATOR", "SUPPORT", "MONITOR", "VOLUNTEER"] as const;
export type ParticipationFunction = (typeof participationFunctions)[number];

export const participationFunctionLabels: Record<ParticipationFunction, string> = {
  COORDINATOR: "Coordenador",
  SUPPORT: "Apoio",
  MONITOR: "Monitor",
  VOLUNTEER: "Voluntário",
};

export const editionAccessKinds = ["OPERATIONAL", "COORDINATION"] as const;
export type EditionAccessKind = (typeof editionAccessKinds)[number];

/** Nome da equipe que o módulo financeiro usou. Ela não recebe participação. */
export const FINANCE_TEAM_NAME = "Financeiro";

export function isFinanceTeamName(name: string | null | undefined) {
  return name?.trim().toLocaleLowerCase("pt-BR") === FINANCE_TEAM_NAME.toLocaleLowerCase("pt-BR");
}

export type LegacyAssignment = {
  editionId: string;
  volunteerId: string;
  role: string;
  classroomId: string | null;
  teamId: string | null;
  /** Nome da equipe do vínculo. Obrigatório para reconhecer a equipe Financeiro. */
  teamName: string | null;
  active: boolean;
  hasUser: boolean;
};

export type ParticipationDraft = {
  editionId: string;
  volunteerId: string;
  participationFunction: ParticipationFunction;
  classroomId: string | null;
  teamId: string | null;
  active: boolean;
};

export type EditionAccessDraft = {
  editionId: string;
  volunteerId: string;
  kind: EditionAccessKind;
  active: boolean;
};

export type CoordinatorConflict = {
  destination: "classroom" | "team";
  id: string;
};

const teamCoordinatorRoles = new Set<string>(["KITCHEN", "PURCHASING", "RECREATION"]);
const loginRoles = new Set<string>(coordinatorRoles);

function classroomParticipation(row: LegacyAssignment, participationFunction: ParticipationFunction, classroomId: string): ParticipationDraft {
  return {
    editionId: row.editionId,
    volunteerId: row.volunteerId,
    participationFunction,
    classroomId,
    teamId: null,
    active: row.active,
  };
}

function teamParticipation(row: LegacyAssignment, participationFunction: ParticipationFunction): ParticipationDraft | null {
  if (!row.teamId || isFinanceTeamName(row.teamName)) return null;
  return {
    editionId: row.editionId,
    volunteerId: row.volunteerId,
    participationFunction,
    classroomId: null,
    teamId: row.teamId,
    active: row.active,
  };
}

/** Participações equivalentes ao vínculo antigo. Não cria acesso nem concessão. */
export function participationsFromLegacy(row: LegacyAssignment): ParticipationDraft[] {
  if (row.role === "COORDINATION" || row.role === "REGISTRATION" || row.role === "FINANCE") return [];
  if (row.role === "CLASS_COORDINATOR") {
    return row.classroomId ? [classroomParticipation(row, "COORDINATOR", row.classroomId)] : [];
  }
  if (teamCoordinatorRoles.has(row.role)) {
    const team = teamParticipation(row, "COORDINATOR");
    return team ? [team] : [];
  }
  if (row.role === "MONITOR") {
    const drafts: ParticipationDraft[] = [];
    if (row.classroomId) drafts.push(classroomParticipation(row, "MONITOR", row.classroomId));
    const team = teamParticipation(row, "MONITOR");
    if (team) drafts.push(team);
    return drafts;
  }
  return [];
}

/**
 * Porta que o vínculo antigo já representava.
 * Papel com login, ou conta já existente, ganha acesso nesta edição.
 * Monitor sem conta não é autorizado. A função nova não passa por aqui.
 */
export function editionAccessFromLegacy(row: LegacyAssignment): EditionAccessDraft | null {
  if (!loginRoles.has(row.role) && !row.hasUser) return null;
  return {
    editionId: row.editionId,
    volunteerId: row.volunteerId,
    kind: row.role === "COORDINATION" ? "COORDINATION" : "OPERATIONAL",
    active: row.active,
  };
}

export function activeCoordinatorConflicts(rows: readonly ParticipationDraft[]): CoordinatorConflict[] {
  const counts = new Map<string, { destination: "classroom" | "team"; id: string; total: number }>();
  for (const row of rows) {
    if (!row.active || row.participationFunction !== "COORDINATOR") continue;
    const destination = row.classroomId ? { destination: "classroom" as const, id: row.classroomId } : row.teamId ? { destination: "team" as const, id: row.teamId } : null;
    if (!destination) continue;
    const key = `${destination.destination}:${destination.id}`;
    const current = counts.get(key) ?? { ...destination, total: 0 };
    current.total += 1;
    counts.set(key, current);
  }
  return [...counts.values()].filter((item) => item.total > 1).map(({ destination, id }) => ({ destination, id }));
}

export function copyLegacyAssignments(rows: readonly LegacyAssignment[]) {
  const participations = rows.flatMap(participationsFromLegacy);
  const accesses = rows.flatMap((row) => {
    const access = editionAccessFromLegacy(row);
    return access ? [access] : [];
  });
  return { participations, accesses, conflicts: activeCoordinatorConflicts(participations) };
}

/** União das participações ativas de uma edição. Outra edição não entra.
 * Chamadas, cozinha, tarefas e relatórios leem estas participações.
 * O vínculo antigo só completa a lista de quem ainda não tem participação nem acesso. */
export function unionParticipationLinks(
  editionId: string,
  rows: readonly { editionId: string; classroomId: string | null; teamId: string | null; active: boolean }[],
) {
  const classroomIds = new Set<string>();
  const teamIds = new Set<string>();
  for (const row of rows) {
    if (!row.active || row.editionId !== editionId) continue;
    if (row.classroomId) classroomIds.add(row.classroomId);
    if (row.teamId) teamIds.add(row.teamId);
  }
  return { classroomIds: [...classroomIds].sort(), teamIds: [...teamIds].sort() };
}

const backfillStart = "-- copia-vinculos:inicio";
const backfillEnd = "-- copia-vinculos:fim";

/** Trecho idempotente da migração. Não reativa acesso já revogado e não grava concessão. */
export function participationBackfillSql(migrationSql: string) {
  const start = migrationSql.indexOf(backfillStart);
  const end = migrationSql.indexOf(backfillEnd);
  if (start < 0 || end <= start) throw new Error("A cópia dos vínculos não está marcada na migração.");
  return migrationSql.slice(start + backfillStart.length, end).trim();
}

export function assertLocalPostgresUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Informe o endereço de um Postgres local.");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("Informe o endereço de um Postgres local.");
  }
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("Esta consulta só aceita localhost. O banco oficial não foi acessado.");
  }
  return url;
}

/** Tabelas que impedem apagar a equipe. A lista acompanha as chaves estrangeiras do schema. */
export const financeTeamDependencySources = [
  { table: "edition_assignments", column: "team_id" },
  { table: "staff_attendance", column: "team_id" },
  { table: "activities", column: "team_id" },
  { table: "tasks", column: "target_team_id" },
  { table: "edition_permission_teams", column: "team_id" },
  { table: "participations", column: "team_id" },
] as const;

export const financeTeamCodeDependencies = [
  "O módulo financeiro permanece no catálogo, nas rotas, nas concessões e na página Financeiro.",
  "Um vínculo antigo com uma equipe chamada Financeiro permanece até o script da edição 2027 confirmar que não há dependências.",
] as const;

function sqlIdent(value: string) {
  if (!/^[a-z_]+$/.test(value)) throw new Error("Identificador de dependência inválido.");
  return `"${value}"`;
}

/** Contagem somente leitura das dependências de uma equipe. O parâmetro $1 é o id da equipe. */
export function financeTeamDependencyCountSql(tables: readonly string[]) {
  const selected = financeTeamDependencySources.filter((source) => tables.includes(source.table));
  if (selected.length === 0) return "SELECT 0::int AS nenhuma_tabela";
  const columns = selected.map((source) =>
    `(SELECT count(*)::int FROM "colonia".${sqlIdent(source.table)} WHERE ${sqlIdent(source.column)} = $1) AS ${sqlIdent(source.table)}`,
  );
  return `SELECT ${columns.join(", ")}`;
}
