import type { PermissionId } from "@colonia/shared";
import {
  canAccessClassroom, canAccessTeam, canSchedule, canSeeActivity, canTarget, classroomFilter, effectiveReach, hasGrant,
} from "@colonia/shared";
import type { Scope } from "./access.js";

export function linkOf(scope: Scope) {
  return {
    classroomId: scope.classroomId,
    teamId: scope.teamId,
    classroomIds: scope.classroomIds,
    teamIds: scope.teamIds,
  };
}

export function allows(scope: Scope, permission: PermissionId) {
  return hasGrant(scope.grants, permission);
}

export function allowsClassroom(scope: Scope, permission: PermissionId, classroomId: string) {
  return canAccessClassroom(scope.grants, permission, linkOf(scope), classroomId);
}

export function allowsTeam(scope: Scope, permission: PermissionId, teamId: string) {
  return canAccessTeam(scope.grants, permission, linkOf(scope), teamId);
}

export function classroomsOf(scope: Scope, permission: PermissionId) {
  return classroomFilter(scope.grants, permission, linkOf(scope));
}

export function seesActivity(scope: Scope, activity: { wholeEdition: boolean; origin: string; classroomIds: readonly string[]; teamId: string | null }) {
  return canSeeActivity(scope.grants, linkOf(scope), activity);
}

export function schedules(scope: Scope, permission: PermissionId, activity: { wholeEdition: boolean; classroomIds: readonly string[]; teamId: string | null }) {
  return canSchedule(scope.grants, permission, linkOf(scope), activity);
}

export function targets(scope: Scope, permission: PermissionId, target: { classroomId: string | null; teamId: string | null }) {
  return canTarget(scope.grants, permission, linkOf(scope), target);
}

/** Recorte de turma. Lista vazia significa que a ação não alcança nenhuma turma. */
export function classroomClause(scope: Scope, permission: PermissionId, field = "id") {
  const ids = classroomsOf(scope, permission);
  if (ids === "all") return {};
  return { [field]: { in: ids } };
}

/** Recorte de presença e tarefas, que podem apontar para turma ou equipe. */
export function membershipClause(scope: Scope, permission: PermissionId) {
  const grant = scope.grants.find((item) => item.permission === permission);
  if (!grant) return { id: { in: [] as string[] } };
  const reach = effectiveReach(grant, linkOf(scope));
  if (reach.classrooms === "all" || reach.teams === "all") return {};
  const or = [
    ...(reach.classrooms.length ? [{ classroomId: { in: reach.classrooms } }] : []),
    ...(reach.teams.length ? [{ teamId: { in: reach.teams } }] : []),
  ];
  return or.length ? { OR: or } : null;
}

export function taskListWhere(scope: Scope) {
  const grant = scope.grants.find((item) => item.permission === "tasks:read");
  if (!grant) return { id: { in: [] as string[] } };
  const reach = effectiveReach(grant, linkOf(scope));
  if (reach.classrooms === "all" || reach.teams === "all") return {};
  return {
    OR: [
      { createdById: scope.actor.userId },
      ...(Array.isArray(reach.classrooms) && reach.classrooms.length ? [{ targetClassroomId: { in: reach.classrooms } }] : []),
      ...(Array.isArray(reach.teams) && reach.teams.length ? [{ targetTeamId: { in: reach.teams } }] : []),
    ],
  };
}
