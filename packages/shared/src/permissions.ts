import { z } from "zod";

/** Módulos da navegação. Administrar permissões abre o controle da edição. */
export const navigationModules = [
  "home", "children", "enrollment", "attendance", "kitchen", "occurrences",
  "schedule", "tasks", "finance", "sponsors", "people", "reports", "editControl",
] as const;

export type NavigationModule = (typeof navigationModules)[number];

export const permissionActions = [
  "view", "create", "edit", "delete", "confirm", "approve", "close", "reopen", "export",
  "record", "reverse", "cancel", "complete", "assign", "reset", "activate", "manage", "moderate",
] as const;

export type PermissionAction = (typeof permissionActions)[number];

export const scopeKinds = ["own", "classrooms", "teams", "all"] as const;
export type ScopeKind = (typeof scopeKinds)[number];

/** Onde a ação recorta dados. `none` vale para a edição inteira. */
export const reachKinds = ["none", "classroom", "team", "both"] as const;
export type ReachKind = (typeof reachKinds)[number];

export type PermissionModule =
  | "enrollment" | "children" | "attendance" | "kitchen" | "occurrences" | "schedule"
  | "tasks" | "finance" | "sponsors" | "people" | "diary" | "editions" | "administration";

export type PermissionDefinition = {
  id: string;
  module: PermissionModule;
  moduleLabel: string;
  nav: NavigationModule | null;
  action: PermissionAction;
  reach: ReachKind;
  label: string;
};

export const permissionCatalog = [
  { id: "classrooms:read", module: "enrollment", moduleLabel: "Turmas", nav: "enrollment", action: "view", reach: "classroom", label: "Visualizar turmas" },
  { id: "enrollments:read", module: "enrollment", moduleLabel: "Turmas", nav: "enrollment", action: "view", reach: "classroom", label: "Visualizar matrículas" },
  { id: "enrollments:manage", module: "enrollment", moduleLabel: "Turmas", nav: "enrollment", action: "confirm", reach: "classroom", label: "Confirmar, reservar ou cancelar" },
  { id: "enrollments:export", module: "enrollment", moduleLabel: "Turmas", nav: "reports", action: "export", reach: "classroom", label: "Exportar matrículas" },
  { id: "diary:read", module: "diary", moduleLabel: "Diário da turma", nav: "enrollment", action: "view", reach: "classroom", label: "Visualizar" },
  { id: "diary:create", module: "diary", moduleLabel: "Diário da turma", nav: "enrollment", action: "create", reach: "classroom", label: "Registrar relato" },
  { id: "diary:edit", module: "diary", moduleLabel: "Diário da turma", nav: "enrollment", action: "edit", reach: "classroom", label: "Editar o próprio relato" },
  { id: "diary:delete", module: "diary", moduleLabel: "Diário da turma", nav: "enrollment", action: "delete", reach: "classroom", label: "Excluir o próprio relato" },
  { id: "diary:moderate", module: "diary", moduleLabel: "Diário da turma", nav: "enrollment", action: "moderate", reach: "classroom", label: "Editar ou excluir relato de outra pessoa" },
  { id: "children:read", module: "children", moduleLabel: "Crianças", nav: "children", action: "view", reach: "classroom", label: "Visualizar" },
  { id: "children:registry", module: "children", moduleLabel: "Crianças", nav: "children", action: "view", reach: "none", label: "Consultar cadastro permanente" },
  { id: "children:create", module: "children", moduleLabel: "Crianças", nav: "children", action: "create", reach: "classroom", label: "Cadastrar" },
  { id: "children:edit", module: "children", moduleLabel: "Crianças", nav: "children", action: "edit", reach: "classroom", label: "Editar ficha" },
  { id: "children:delete", module: "children", moduleLabel: "Crianças", nav: "children", action: "delete", reach: "classroom", label: "Excluir" },
  { id: "attendance:read", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "view", reach: "classroom", label: "Visualizar chamada" },
  { id: "attendance:write", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "record", reach: "classroom", label: "Registrar chamada" },
  { id: "attendance:close", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "close", reach: "classroom", label: "Encerrar chamada" },
  { id: "attendance:reopen", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "reopen", reach: "classroom", label: "Reabrir chamada" },
  { id: "attendance:export", module: "attendance", moduleLabel: "Chamada", nav: "reports", action: "export", reach: "classroom", label: "Exportar presença" },
  { id: "staff:read", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "view", reach: "both", label: "Visualizar presença da equipe" },
  { id: "staff:write", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "record", reach: "both", label: "Registrar presença da equipe" },
  { id: "visitors:write", module: "attendance", moduleLabel: "Chamada", nav: "attendance", action: "record", reach: "none", label: "Registrar visitantes" },
  { id: "kitchen:read", module: "kitchen", moduleLabel: "Cozinha", nav: "kitchen", action: "view", reach: "none", label: "Visualizar" },
  { id: "kitchen:export", module: "kitchen", moduleLabel: "Cozinha", nav: "reports", action: "export", reach: "none", label: "Exportar restrições" },
  { id: "menu:write", module: "kitchen", moduleLabel: "Cozinha", nav: "kitchen", action: "edit", reach: "none", label: "Editar cardápio" },
  { id: "restrictions:write", module: "kitchen", moduleLabel: "Cozinha", nav: "kitchen", action: "create", reach: "none", label: "Cadastrar termo de restrição" },
  { id: "occurrences:read", module: "occurrences", moduleLabel: "Ocorrências", nav: "occurrences", action: "view", reach: "classroom", label: "Visualizar" },
  { id: "occurrences:write", module: "occurrences", moduleLabel: "Ocorrências", nav: "occurrences", action: "create", reach: "classroom", label: "Registrar" },
  { id: "occurrences:edit", module: "occurrences", moduleLabel: "Ocorrências", nav: "occurrences", action: "edit", reach: "classroom", label: "Editar" },
  { id: "schedule:read", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "view", reach: "both", label: "Visualizar" },
  { id: "schedule:create", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "create", reach: "both", label: "Cadastrar atividade" },
  { id: "schedule:edit", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "edit", reach: "both", label: "Editar atividade" },
  { id: "schedule:delete", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "delete", reach: "both", label: "Excluir atividade" },
  { id: "presentations:read", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "view", reach: "both", label: "Visualizar responsáveis" },
  { id: "presentations:create", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "create", reach: "both", label: "Cadastrar responsável" },
  { id: "presentations:edit", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "edit", reach: "both", label: "Editar responsável" },
  { id: "presentations:delete", module: "schedule", moduleLabel: "Cronograma", nav: "schedule", action: "delete", reach: "both", label: "Excluir responsável" },
  { id: "tasks:read", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "view", reach: "both", label: "Visualizar" },
  { id: "tasks:write", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "create", reach: "both", label: "Cadastrar" },
  { id: "tasks:approve", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "approve", reach: "none", label: "Aprovar" },
  { id: "tasks:complete", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "complete", reach: "both", label: "Concluir" },
  { id: "tasks:reopen", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "reopen", reach: "both", label: "Reabrir" },
  { id: "tasks:cancel", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "cancel", reach: "both", label: "Cancelar" },
  { id: "tasks:assign", module: "tasks", moduleLabel: "Tarefas", nav: "tasks", action: "assign", reach: "both", label: "Definir quem executa" },
  { id: "tasks:export", module: "tasks", moduleLabel: "Tarefas", nav: "reports", action: "export", reach: "both", label: "Exportar" },
  { id: "finance:read", module: "finance", moduleLabel: "Financeiro", nav: "finance", action: "view", reach: "none", label: "Visualizar lançamentos" },
  { id: "finance:write", module: "finance", moduleLabel: "Financeiro", nav: "finance", action: "create", reach: "none", label: "Lançar" },
  { id: "finance:reverse", module: "finance", moduleLabel: "Financeiro", nav: "finance", action: "reverse", reach: "none", label: "Estornar" },
  { id: "finance:export", module: "finance", moduleLabel: "Financeiro", nav: "reports", action: "export", reach: "none", label: "Exportar" },
  { id: "purchases:read", module: "finance", moduleLabel: "Financeiro", nav: "finance", action: "view", reach: "none", label: "Visualizar compras" },
  { id: "purchases:write", module: "finance", moduleLabel: "Financeiro", nav: "finance", action: "create", reach: "none", label: "Registrar compra" },
  { id: "sponsors:read", module: "sponsors", moduleLabel: "Patrocinadores", nav: "sponsors", action: "view", reach: "none", label: "Visualizar" },
  { id: "sponsors:write", module: "sponsors", moduleLabel: "Patrocinadores", nav: "sponsors", action: "create", reach: "none", label: "Cadastrar" },
  { id: "volunteers:read", module: "people", moduleLabel: "Voluntários", nav: "people", action: "view", reach: "none", label: "Visualizar cadastro permanente" },
  { id: "volunteers:write", module: "people", moduleLabel: "Voluntários", nav: "people", action: "create", reach: "none", label: "Cadastrar no cadastro permanente" },
  { id: "people:write", module: "people", moduleLabel: "Voluntários", nav: "people", action: "create", reach: "none", label: "Vincular à edição" },
  { id: "accounts:reset", module: "people", moduleLabel: "Voluntários", nav: "people", action: "reset", reach: "none", label: "Redefinir senha" },
  { id: "accounts:activate", module: "people", moduleLabel: "Voluntários", nav: "people", action: "activate", reach: "none", label: "Ativar ou desativar conta" },
  { id: "editions:read", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "view", reach: "none", label: "Visualizar" },
  { id: "editions:create", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "create", reach: "none", label: "Cadastrar" },
  { id: "editions:edit", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "edit", reach: "none", label: "Editar" },
  { id: "editions:delete", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "delete", reach: "none", label: "Excluir" },
  { id: "edition:close", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "close", reach: "none", label: "Encerrar" },
  { id: "edition:read-closed", module: "editions", moduleLabel: "Edições", nav: "editControl", action: "view", reach: "none", label: "Consultar edição encerrada" },
  { id: "access:manage", module: "administration", moduleLabel: "Administração", nav: "editControl", action: "manage", reach: "none", label: "Administrar permissões" },
] as const satisfies readonly PermissionDefinition[];

export type PermissionId = (typeof permissionCatalog)[number]["id"];

const catalogById = new Map(permissionCatalog.map((item) => [item.id, item]));
const permissionIds = new Set<string>(permissionCatalog.map((item) => item.id));

export function isPermissionId(value: string): value is PermissionId {
  return permissionIds.has(value);
}

export function permissionDefinition(id: PermissionId) {
  const item = catalogById.get(id);
  if (!item) throw new Error(`Permissão ausente do catálogo: ${id}`);
  return item;
}

function reachKind(permission: PermissionId): ReachKind {
  return permissionDefinition(permission).reach as ReachKind;
}

export type PermissionGrant = {
  permission: PermissionId;
  scope: ScopeKind;
  classroomIds: string[];
  teamIds: string[];
};

export type AccessLink = {
  classroomId: string | null;
  teamId: string | null;
  /** Quando presente, inclusive vazio, substitui o identificador único. A abrangência própria usa todas as participações ativas. */
  classroomIds?: readonly string[];
  teamIds?: readonly string[];
};

function uniqueIds(ids: readonly string[]) {
  return [...new Set(ids)];
}

export function linkClassrooms(link: AccessLink) {
  if (link.classroomIds) return uniqueIds(link.classroomIds);
  return link.classroomId ? [link.classroomId] : [];
}

export function linkTeams(link: AccessLink) {
  if (link.teamIds) return uniqueIds(link.teamIds);
  return link.teamId ? [link.teamId] : [];
}

export type EffectiveReach = {
  classrooms: "all" | string[];
  teams: "all" | string[];
};

export function coordinationGrants(): PermissionGrant[] {
  return permissionCatalog.map((item) => ({ permission: item.id, scope: "all", classroomIds: [], teamIds: [] }));
}

const legacyMatrix = {
  CLASS_COORDINATOR: [
    "classrooms:read", "children:read", "enrollments:read",
    "attendance:read", "attendance:write", "attendance:reopen", "staff:read", "staff:write",
    "occurrences:read", "occurrences:write", "schedule:read", "presentations:read", "tasks:read", "tasks:write",
    "diary:read", "diary:write",
  ],
  KITCHEN: ["kitchen:read", "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  PURCHASING: ["purchases:read", "purchases:write", "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  RECREATION: ["schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  FINANCE: [
    "finance:read", "finance:write", "finance:reverse", "purchases:read", "sponsors:read",
    "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write",
  ],
  REGISTRATION: ["schedule:read", "presentations:read"],
  MONITOR: ["schedule:read", "presentations:read"],
} as const;

const legacyExpansion: Record<string, readonly PermissionId[]> = {
  "children:write": ["children:create", "children:edit", "children:delete"],
  "attendance:read": ["attendance:read", "attendance:export"],
  "attendance:write": ["attendance:write", "attendance:close"],
  "enrollments:read": ["enrollments:read", "enrollments:export"],
  "kitchen:read": ["kitchen:read", "kitchen:export"],
  "occurrences:write": ["occurrences:write", "occurrences:edit"],
  "schedule:write": ["schedule:create", "schedule:edit", "schedule:delete"],
  "presentations:write": ["presentations:create", "presentations:edit", "presentations:delete"],
  "tasks:read": ["tasks:read", "tasks:export"],
  "tasks:write": ["tasks:write", "tasks:complete", "tasks:reopen", "tasks:cancel", "tasks:assign"],
  "finance:read": ["finance:read", "finance:export"],
  "diary:write": ["diary:create", "diary:edit", "diary:delete"],
  "accounts:reset": ["accounts:reset", "accounts:activate"],
  "editions:manage": ["editions:read", "editions:create", "editions:edit", "editions:delete"],
};

function expandLegacy(key: string): PermissionId[] {
  const expanded = legacyExpansion[key];
  if (expanded) return [...expanded];
  return isPermissionId(key) ? [key] : [];
}

function legacyScope(permission: PermissionId): ScopeKind {
  // O quadro de apresentações era visível por inteiro para quem podia lê-lo.
  // A abrangência própria vale para o que recorta turma ou equipe, como chamada e tarefas.
  if (permission === "presentations:read") return "all";
  return permissionDefinition(permission).reach === "none" ? "all" : "own";
}

/** Acesso equivalente à matriz antiga. A coordenação geral não é gravada: ela recebe o catálogo inteiro. */
export function legacyGrants(role: string): PermissionGrant[] {
  if (role === "COORDINATION") return coordinationGrants();
  const keys = legacyMatrix[role as keyof typeof legacyMatrix] ?? [];
  const grants: PermissionGrant[] = [];
  const seen = new Set<string>();
  for (const key of keys) {
    for (const permission of expandLegacy(key)) {
      if (seen.has(permission)) continue;
      seen.add(permission);
      grants.push({ permission, scope: legacyScope(permission), classroomIds: [], teamIds: [] });
    }
  }
  return grants;
}

/** Linhas da migração, na mesma ordem do pacote legado. Coordenação geral fica de fora. */
export function legacyMigrationRows(): Array<{ role: string; permission: PermissionId; scope: "OWN" | "ALL" }> {
  return Object.keys(legacyMatrix).flatMap((role) => legacyGrants(role).map((grant) => ({
    role,
    permission: grant.permission,
    scope: grant.scope === "all" ? "ALL" as const : "OWN" as const,
  })));
}

export function effectiveReach(grant: PermissionGrant, link: AccessLink): EffectiveReach {
  const reach = reachKind(grant.permission);
  if (reach === "none" || grant.scope === "all") return { classrooms: "all", teams: "all" };
  if (grant.scope === "own") {
    return {
      classrooms: reach === "team" ? [] : linkClassrooms(link),
      teams: reach === "classroom" ? [] : linkTeams(link),
    };
  }
  if (grant.scope === "classrooms") return { classrooms: [...grant.classroomIds], teams: [] };
  return { classrooms: [], teams: [...grant.teamIds] };
}

export function hasGrant(grants: readonly PermissionGrant[], permission: PermissionId) {
  return grants.some((grant) => grant.permission === permission);
}

export function grantFor(grants: readonly PermissionGrant[], permission: PermissionId) {
  return grants.find((grant) => grant.permission === permission) ?? null;
}

function coversSet(ceiling: "all" | readonly string[], requested: "all" | readonly string[]) {
  if (requested === "all") return ceiling === "all";
  if (ceiling === "all") return true;
  return requested.every((id) => ceiling.includes(id));
}

export function grantCovers(actor: PermissionGrant, requested: PermissionGrant, actorLink: AccessLink, targetLink: AccessLink) {
  if (actor.permission !== requested.permission) return false;
  const reach = reachKind(requested.permission);
  if (reach === "none") return requested.scope === "all" && actor.scope === "all";
  const ceiling = effectiveReach(actor, actorLink);
  const target = effectiveReach(requested, targetLink);
  if (reach !== "team" && !coversSet(ceiling.classrooms, target.classrooms)) return false;
  if (reach !== "classroom" && !coversSet(ceiling.teams, target.teams)) return false;
  return true;
}

export function canAccessClassroom(grants: readonly PermissionGrant[], permission: PermissionId, link: AccessLink, classroomId: string) {
  const grant = grantFor(grants, permission);
  if (!grant) return false;
  const reach = effectiveReach(grant, link);
  return reach.classrooms === "all" || reach.classrooms.includes(classroomId);
}

export function canAccessTeam(grants: readonly PermissionGrant[], permission: PermissionId, link: AccessLink, teamId: string) {
  const grant = grantFor(grants, permission);
  if (!grant) return false;
  const reach = effectiveReach(grant, link);
  return reach.teams === "all" || reach.teams.includes(teamId);
}

export function classroomFilter(grants: readonly PermissionGrant[], permission: PermissionId, link: AccessLink): "all" | string[] {
  const grant = grantFor(grants, permission);
  if (!grant) return [];
  return effectiveReach(grant, link).classrooms;
}

export function canSeeActivity(
  grants: readonly PermissionGrant[],
  link: AccessLink,
  activity: { wholeEdition: boolean; origin: string; classroomIds: readonly string[]; teamId: string | null },
) {
  if (!hasGrant(grants, "schedule:read")) return false;
  if (activity.wholeEdition || activity.origin === "GENERAL") return true;
  if (activity.teamId && canAccessTeam(grants, "schedule:read", link, activity.teamId)) return true;
  return activity.classroomIds.some((id) => canAccessClassroom(grants, "schedule:read", link, id));
}

export function canSchedule(
  grants: readonly PermissionGrant[],
  permission: PermissionId,
  link: AccessLink,
  activity: { wholeEdition: boolean; classroomIds: readonly string[]; teamId: string | null },
) {
  const grant = grantFor(grants, permission);
  if (!grant) return false;
  const reach = effectiveReach(grant, link);
  if (reach.classrooms === "all" || reach.teams === "all") return true;
  if (activity.wholeEdition) return false;
  if (activity.teamId) return reach.teams.includes(activity.teamId);
  return activity.classroomIds.length > 0 && activity.classroomIds.every((id) => reach.classrooms.includes(id));
}

export function canTarget(
  grants: readonly PermissionGrant[],
  permission: PermissionId,
  link: AccessLink,
  target: { classroomId: string | null; teamId: string | null },
) {
  const grant = grantFor(grants, permission);
  if (!grant) return false;
  const reach = effectiveReach(grant, link);
  if (reach.classrooms === "all" || reach.teams === "all") return true;
  if (target.classroomId && reach.classrooms.includes(target.classroomId)) return true;
  return Boolean(target.teamId && reach.teams.includes(target.teamId));
}

export function modulesForGrants(grants: readonly PermissionGrant[]): NavigationModule[] {
  const ids = new Set<NavigationModule>(["home"]);
  for (const grant of grants) {
    const nav = permissionDefinition(grant.permission).nav;
    if (nav) ids.add(nav);
  }
  return navigationModules.filter((module) => ids.has(module));
}

export function grantError(grant: PermissionGrant, link: AccessLink, classroomIds: readonly string[], teamIds: readonly string[]) {
  const reach = reachKind(grant.permission);
  if (reach === "none") {
    if (grant.scope !== "all" || grant.classroomIds.length > 0 || grant.teamIds.length > 0) {
      return "Esta ação vale para a edição inteira.";
    }
    return null;
  }
  if (grant.scope === "all") {
    if (grant.classroomIds.length > 0 || grant.teamIds.length > 0) return "A edição inteira não usa uma lista separada.";
    return null;
  }
  if (grant.scope === "own") {
    if (reach === "classroom" && linkClassrooms(link).length === 0) return "Esta pessoa não tem turma própria.";
    if (reach === "team" && linkTeams(link).length === 0) return "Esta pessoa não tem equipe própria.";
    if (reach === "both" && linkClassrooms(link).length === 0 && linkTeams(link).length === 0) return "Esta pessoa não tem turma nem equipe própria.";
    if (grant.classroomIds.length > 0 || grant.teamIds.length > 0) return "A abrangência própria não lista turmas nem equipes.";
    return null;
  }
  if (grant.scope === "classrooms") {
    if (reach === "team") return "Esta ação não se limita por turma.";
    if (grant.teamIds.length > 0) return "A seleção de turmas não inclui equipes.";
    if (grant.classroomIds.length === 0) return "Escolha ao menos uma turma.";
    if (new Set(grant.classroomIds).size !== grant.classroomIds.length) return "Há uma turma repetida.";
    if (grant.classroomIds.some((id) => !classroomIds.includes(id))) return "Há uma turma fora desta edição.";
    return null;
  }
  if (reach === "classroom") return "Esta ação não se limita por equipe.";
  if (grant.classroomIds.length > 0) return "A seleção de equipes não inclui turmas.";
  if (grant.teamIds.length === 0) return "Escolha ao menos uma equipe.";
  if (new Set(grant.teamIds).size !== grant.teamIds.length) return "Há uma equipe repetida.";
  if (grant.teamIds.some((id) => !teamIds.includes(id))) return "Há uma equipe fora desta edição.";
  return null;
}

export function mergeGrants(
  current: readonly PermissionGrant[],
  proposed: readonly PermissionGrant[],
  ceiling: readonly PermissionGrant[],
  actorLink: AccessLink,
  targetLink: AccessLink,
): { ok: true; grants: PermissionGrant[] } | { ok: false; message: string } {
  const seen = new Set<string>();
  for (const grant of proposed) {
    if (seen.has(grant.permission)) return { ok: false, message: "Cada ação só pode ser concedida uma vez." };
    seen.add(grant.permission);
    const allowed = ceiling.find((item) => item.permission === grant.permission);
    if (!allowed || !grantCovers(allowed, grant, actorLink, targetLink)) {
      return { ok: false, message: "Não é possível conceder um acesso maior que o seu." };
    }
  }
  const preserved = current.filter((grant) => {
    const allowed = ceiling.find((item) => item.permission === grant.permission);
    return !allowed || !grantCovers(allowed, grant, actorLink, targetLink);
  });
  return { ok: true, grants: [...preserved, ...proposed] };
}

export const permissionGrantSchema = z.object({
  permission: z.string(),
  scope: z.enum(scopeKinds),
  classroomIds: z.array(z.uuid()).max(200).default([]),
  teamIds: z.array(z.uuid()).max(200).default([]),
}).strict();

export function parseGrants(input: unknown): { ok: true; grants: PermissionGrant[] } | { ok: false; message: string } {
  const parsed = z.array(permissionGrantSchema).max(permissionCatalog.length).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Confira as permissões informadas." };
  const grants: PermissionGrant[] = [];
  for (const item of parsed.data) {
    if (!isPermissionId(item.permission)) return { ok: false, message: "Há uma ação que o sistema não reconhece." };
    grants.push({ permission: item.permission, scope: item.scope, classroomIds: item.classroomIds, teamIds: item.teamIds });
  }
  return { ok: true, grants };
}

export const coordinatorRoles = ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE"] as const;

export function roleReceivesLogin(role: string) {
  return (coordinatorRoles as readonly string[]).includes(role);
}
