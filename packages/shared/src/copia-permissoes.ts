import {
  effectiveReach,
  grantCovers,
  grantError,
  permissionDefinition,
  type AccessLink,
  type PermissionGrant,
  type ReachKind,
} from "./permissions.js";

export type CopiaPermissaoOmitida = {
  permission: string;
  label: string;
  reason: string;
};

export type RascunhoCopiaPermissoes = {
  grants: PermissionGrant[];
  omitted: CopiaPermissaoOmitida[];
};

function rotuloPermissao(permission: string) {
  try {
    return permissionDefinition(permission as PermissionGrant["permission"]).label;
  } catch {
    return permission;
  }
}

function concessaoAjustada(
  grant: PermissionGrant,
  classroomIds: readonly string[],
  teamIds: readonly string[],
): PermissionGrant | { reason: string } {
  if (grant.scope === "own" || grant.scope === "all") {
    return { permission: grant.permission, scope: grant.scope, classroomIds: [], teamIds: [] };
  }
  if (grant.scope === "classrooms") {
    const ids = [...new Set(grant.classroomIds.filter((id) => classroomIds.includes(id)))];
    if (!ids.length) return { reason: "Nenhuma turma copiada permanece nesta edição." };
    return { permission: grant.permission, scope: "classrooms", classroomIds: ids, teamIds: [] };
  }
  const ids = [...new Set(grant.teamIds.filter((id) => teamIds.includes(id)))];
  if (!ids.length) return { reason: "Nenhuma equipe copiada permanece nesta edição." };
  return { permission: grant.permission, scope: "teams", classroomIds: [], teamIds: ids };
}

function idsNoTeto(ids: readonly string[], teto: "all" | readonly string[]) {
  if (teto === "all") return [...ids];
  return ids.filter((id) => teto.includes(id));
}

function grantValido(
  grant: PermissionGrant,
  teto: PermissionGrant,
  actorLink: AccessLink,
  targetLink: AccessLink,
  classroomIds: readonly string[],
  teamIds: readonly string[],
) {
  if (grantError(grant, targetLink, classroomIds, teamIds)) return null;
  if (!grantCovers(teto, grant, actorLink, targetLink)) return null;
  return grant;
}

function reduzirAbrangenciaTotal(
  grant: PermissionGrant,
  teto: PermissionGrant,
  actorLink: AccessLink,
  targetLink: AccessLink,
  classroomIds: readonly string[],
  teamIds: readonly string[],
  reach: ReachKind,
  ceiling: ReturnType<typeof effectiveReach>,
): PermissionGrant | null {
  const tentar = (candidato: PermissionGrant) => grantValido(candidato, teto, actorLink, targetLink, classroomIds, teamIds);
  if (reach === "classroom" || reach === "both") {
    const ids = idsNoTeto(ceiling.classrooms === "all" ? classroomIds : ceiling.classrooms, classroomIds);
    const reduzida = tentar({ permission: grant.permission, scope: "classrooms", classroomIds: ids, teamIds: [] });
    if (reduzida) return reduzida;
  }
  if (reach === "team" || reach === "both") {
    const ids = idsNoTeto(ceiling.teams === "all" ? teamIds : ceiling.teams, teamIds);
    const reduzida = tentar({ permission: grant.permission, scope: "teams", classroomIds: [], teamIds: ids });
    if (reduzida) return reduzida;
  }
  return tentar({ permission: grant.permission, scope: "own", classroomIds: [], teamIds: [] });
}

function reduzirAoTeto(
  grant: PermissionGrant,
  teto: PermissionGrant,
  actorLink: AccessLink,
  targetLink: AccessLink,
  classroomIds: readonly string[],
  teamIds: readonly string[],
): PermissionGrant | null {
  if (grantCovers(teto, grant, actorLink, targetLink)) return grant;
  const reach: ReachKind = permissionDefinition(grant.permission).reach;
  if (reach === "none" || grant.scope === "own") return null;
  const ceiling = effectiveReach(teto, actorLink);
  const tentar = (candidato: PermissionGrant) => grantValido(candidato, teto, actorLink, targetLink, classroomIds, teamIds);

  if (grant.scope === "classrooms") {
    const ids = idsNoTeto(grant.classroomIds, ceiling.classrooms);
    if (!ids.length) return null;
    return tentar({ permission: grant.permission, scope: "classrooms", classroomIds: ids, teamIds: [] });
  }
  if (grant.scope === "teams") {
    const ids = idsNoTeto(grant.teamIds, ceiling.teams);
    if (!ids.length) return null;
    return tentar({ permission: grant.permission, scope: "teams", classroomIds: [], teamIds: ids });
  }

  return reduzirAbrangenciaTotal(grant, teto, actorLink, targetLink, classroomIds, teamIds, reach, ceiling);
}

/** Monta o rascunho da cópia. Não grava, não copia credenciais e não usa a matriz da coordenação geral. */
export function rascunhoCopiaPermissoes(input: {
  sourceKind: "OPERATIONAL" | "COORDINATION" | null;
  sourceGrants: readonly PermissionGrant[];
  actorGrants: readonly PermissionGrant[];
  actorLink: AccessLink;
  targetLink: AccessLink;
  classroomIds: readonly string[];
  teamIds: readonly string[];
}): RascunhoCopiaPermissoes {
  if (input.sourceKind === "COORDINATION") {
    return {
      grants: [],
      omitted: [{
        permission: "coordination",
        label: "Coordenação geral",
        reason: "Os privilégios da coordenação geral não são copiados.",
      }],
    };
  }
  if (!input.sourceKind) {
    return {
      grants: [],
      omitted: [{
        permission: "access",
        label: "Acesso da edição",
        reason: "A pessoa escolhida como modelo ainda não tem acesso nesta edição.",
      }],
    };
  }

  const grants: PermissionGrant[] = [];
  const omitted: CopiaPermissaoOmitida[] = [];
  const vistos = new Set<string>();

  for (const origem of input.sourceGrants) {
    if (vistos.has(origem.permission)) continue;
    vistos.add(origem.permission);
    const ajustada = concessaoAjustada(origem, input.classroomIds, input.teamIds);
    if ("reason" in ajustada) {
      omitted.push({ permission: origem.permission, label: rotuloPermissao(origem.permission), reason: ajustada.reason });
      continue;
    }
    const erroAlvo = grantError(ajustada, input.targetLink, input.classroomIds, input.teamIds);
    if (erroAlvo) {
      omitted.push({ permission: origem.permission, label: rotuloPermissao(origem.permission), reason: erroAlvo });
      continue;
    }
    const teto = input.actorGrants.find((item) => item.permission === ajustada.permission);
    const coberta = teto
      ? reduzirAoTeto(ajustada, teto, input.actorLink, input.targetLink, input.classroomIds, input.teamIds)
      : null;
    if (!coberta) {
      omitted.push({
        permission: origem.permission,
        label: rotuloPermissao(origem.permission),
        reason: "Esta permissão ultrapassa o limite de quem administra.",
      });
      continue;
    }
    grants.push(coberta);
  }

  return { grants, omitted };
}
