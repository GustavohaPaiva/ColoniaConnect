import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  canAccessClassroom, canSchedule, canSeeActivity, canTarget, coordinationGrants, effectiveReach, grantCovers, grantError,
  hasGrant, legacyGrants, legacyMigrationRows, mergeGrants, modulesForGrants, permissionCatalog, roleReceivesLogin,
} from "./permissions.js";

const sala = { classroomId: "sala-a", teamId: null };
const outra = { classroomId: "sala-b", teamId: null };
const cozinha = { classroomId: null, teamId: "cozinha" };

test("the catalog has one definition per action and no unused duplicate", () => {
  const ids = permissionCatalog.map((item) => item.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(permissionCatalog.every((item) => item.label.length > 0 && item.moduleLabel.length > 0)).toBe(true);
});

test("coordination receives every action and other legacy roles keep their previous boundary", () => {
  const coordination = coordinationGrants();
  expect(coordination).toHaveLength(permissionCatalog.length);
  expect(hasGrant(coordination, "access:manage")).toBe(true);
  expect(hasGrant(coordination, "diary:moderate")).toBe(true);
  expect(hasGrant(coordination, "finance:read")).toBe(true);

  const classroom = legacyGrants("CLASS_COORDINATOR");
  expect(hasGrant(classroom, "children:read")).toBe(true);
  expect(hasGrant(classroom, "attendance:close")).toBe(true);
  expect(hasGrant(classroom, "diary:delete")).toBe(true);
  expect(hasGrant(classroom, "diary:moderate")).toBe(false);
  expect(hasGrant(classroom, "finance:read")).toBe(false);
  expect(hasGrant(classroom, "access:manage")).toBe(false);
  expect(hasGrant(classroom, "children:create")).toBe(false);

  expect(hasGrant(legacyGrants("KITCHEN"), "kitchen:read")).toBe(true);
  expect(hasGrant(legacyGrants("KITCHEN"), "children:read")).toBe(false);
  expect(hasGrant(legacyGrants("KITCHEN"), "occurrences:read")).toBe(false);
  expect(hasGrant(legacyGrants("FINANCE"), "finance:reverse")).toBe(true);
  expect(hasGrant(legacyGrants("PURCHASING"), "finance:reverse")).toBe(false);
  expect(hasGrant(legacyGrants("PURCHASING"), "purchases:write")).toBe(true);
  expect(hasGrant(legacyGrants("RECREATION"), "classrooms:read")).toBe(false);
  expect(hasGrant(legacyGrants("MONITOR"), "attendance:write")).toBe(false);
  expect(hasGrant(legacyGrants("REGISTRATION"), "enrollments:read")).toBe(false);
  expect(legacyGrants("MONITOR")).toHaveLength(2);
  expect(legacyGrants("KITCHEN").find((grant) => grant.permission === "presentations:read")?.scope).toBe("all");
  expect(legacyGrants("CLASS_COORDINATOR").find((grant) => grant.permission === "schedule:read")?.scope).toBe("own");
});

test("a new coordinator without stored grants has no module access", () => {
  expect(legacyGrants("DESCONHECIDO")).toEqual([]);
  expect(modulesForGrants([])).toEqual(["home"]);
});

test("legacy navigation keeps each role on the modules it already used", () => {
  expect(modulesForGrants(legacyGrants("CLASS_COORDINATOR"))).toEqual([
    "home", "children", "enrollment", "attendance", "occurrences", "schedule", "tasks", "reports",
  ]);
  expect(modulesForGrants(legacyGrants("KITCHEN"))).toEqual(["home", "attendance", "kitchen", "schedule", "tasks", "reports"]);
  expect(modulesForGrants(legacyGrants("FINANCE"))).toContain("finance");
  expect(modulesForGrants(legacyGrants("FINANCE"))).toContain("sponsors");
  expect(modulesForGrants(legacyGrants("COORDINATION"))).toContain("editControl");
});

test("own scope stays on the original link and an extra classroom does not replace it", () => {
  const own = legacyGrants("CLASS_COORDINATOR").find((grant) => grant.permission === "attendance:write");
  expect(own).toBeTruthy();
  expect(canAccessClassroom([own!], "attendance:write", sala, "sala-a")).toBe(true);
  expect(canAccessClassroom([own!], "attendance:write", sala, "sala-b")).toBe(false);
  const extra = { permission: "attendance:write" as const, scope: "classrooms" as const, classroomIds: ["sala-b"], teamIds: [] };
  expect(canAccessClassroom([extra], "attendance:write", sala, "sala-b")).toBe(true);
  expect(canAccessClassroom([extra], "attendance:write", sala, "sala-a")).toBe(false);
});

test("schedule visibility keeps the general program and limits local activities", () => {
  const grants = legacyGrants("CLASS_COORDINATOR");
  expect(canSeeActivity(grants, sala, { wholeEdition: true, origin: "GENERAL", classroomIds: [], teamId: null })).toBe(true);
  expect(canSeeActivity(grants, sala, { wholeEdition: false, origin: "LOCAL", classroomIds: ["sala-a"], teamId: null })).toBe(true);
  expect(canSeeActivity(grants, sala, { wholeEdition: false, origin: "LOCAL", classroomIds: ["sala-b"], teamId: null })).toBe(false);
  expect(canSchedule(grants, "schedule:create", sala, { wholeEdition: false, classroomIds: ["sala-a"], teamId: null })).toBe(false);
  const editor = [{ permission: "schedule:create" as const, scope: "classrooms" as const, classroomIds: ["sala-a"], teamIds: [] }];
  expect(canSchedule(editor, "schedule:create", sala, { wholeEdition: false, classroomIds: ["sala-a"], teamId: null })).toBe(true);
  expect(canSchedule(editor, "schedule:create", sala, { wholeEdition: true, classroomIds: [], teamId: null })).toBe(false);
});

test("a delegated administrator cannot grant a wider scope or an action they do not have", () => {
  const ceiling = [
    { permission: "attendance:write" as const, scope: "classrooms" as const, classroomIds: ["sala-a"], teamIds: [] },
    { permission: "access:manage" as const, scope: "all" as const, classroomIds: [], teamIds: [] },
  ];
  const wider = { permission: "attendance:write" as const, scope: "all" as const, classroomIds: [], teamIds: [] };
  expect(grantCovers(ceiling[0], wider, sala, outra)).toBe(false);
  const sameRoom = { permission: "attendance:write" as const, scope: "own" as const, classroomIds: [], teamIds: [] };
  expect(grantCovers(ceiling[0], sameRoom, sala, sala)).toBe(true);
  expect(grantCovers(ceiling[0], sameRoom, sala, outra)).toBe(false);
  const finance = { permission: "finance:read" as const, scope: "all" as const, classroomIds: [], teamIds: [] };
  const merged = mergeGrants([finance], [sameRoom], ceiling, sala, sala);
  expect(merged.ok).toBe(true);
  if (merged.ok) expect(merged.grants.map((grant) => grant.permission).sort()).toEqual(["attendance:write", "finance:read"]);
  const revoked = mergeGrants([sameRoom, finance], [], ceiling, sala, sala);
  expect(revoked.ok).toBe(true);
  if (revoked.ok) expect(revoked.grants).toEqual([finance]);
  expect(mergeGrants([], [finance], ceiling, sala, sala).ok).toBe(false);
});

test("task scope follows the grant and not only the original team", () => {
  const ownTeam = legacyGrants("KITCHEN").find((grant) => grant.permission === "tasks:complete")!;
  expect(canTarget([ownTeam], "tasks:complete", cozinha, { classroomId: null, teamId: "cozinha" })).toBe(true);
  expect(canTarget([ownTeam], "tasks:complete", cozinha, { classroomId: "sala-a", teamId: null })).toBe(false);
  const borrowed = { permission: "tasks:complete" as const, scope: "classrooms" as const, classroomIds: ["sala-a"], teamIds: [] };
  expect(canTarget([borrowed], "tasks:complete", cozinha, { classroomId: "sala-a", teamId: null })).toBe(true);
});

test("edition-wide actions reject a classroom list and own scope needs a link", () => {
  expect(grantError({ permission: "finance:read", scope: "classrooms", classroomIds: ["sala-a"], teamIds: [] }, sala, ["sala-a"], [])).toMatch(/edição inteira/);
  expect(grantError({ permission: "attendance:write", scope: "own", classroomIds: [], teamIds: [] }, { classroomId: null, teamId: null }, [], [])).toMatch(/turma própria/);
  expect(grantError({ permission: "attendance:write", scope: "classrooms", classroomIds: [], teamIds: [] }, sala, ["sala-a"], [])).toMatch(/ao menos uma turma/);
  expect(grantError({ permission: "attendance:write", scope: "own", classroomIds: [], teamIds: [] }, sala, ["sala-a"], [])).toBeNull();
  const varias = { classroomId: null, teamId: null, classroomIds: ["sala-a", "sala-b"], teamIds: ["cozinha"] };
  expect(effectiveReach({ permission: "schedule:read", scope: "own", classroomIds: [], teamIds: [] }, varias)).toEqual({
    classrooms: ["sala-a", "sala-b"], teams: ["cozinha"],
  });
  expect(canAccessClassroom([{ permission: "children:read", scope: "own", classroomIds: [], teamIds: [] }], "children:read", varias, "sala-b")).toBe(true);
  expect(grantError({ permission: "attendance:write", scope: "own", classroomIds: [], teamIds: [] }, varias, ["sala-a", "sala-b"], ["cozinha"])).toBeNull();
  expect(effectiveReach(
    { permission: "children:read", scope: "own", classroomIds: [], teamIds: [] },
    { classroomId: "sala-a", teamId: null, classroomIds: [], teamIds: [] },
  ).classrooms).toEqual([]);
});

test("only coordinators receive a login and the migration lists every legacy row", () => {
  expect(roleReceivesLogin("CLASS_COORDINATOR")).toBe(true);
  expect(roleReceivesLogin("KITCHEN")).toBe(true);
  expect(roleReceivesLogin("MONITOR")).toBe(false);
  expect(roleReceivesLogin("REGISTRATION")).toBe(false);
  const sql = readFileSync(new URL("../../../prisma/migrations/20261216210000_edition_permissions/migration.sql", import.meta.url), "utf8");
  for (const row of legacyMigrationRows()) {
    expect(sql).toContain(`('${row.role}', '${row.permission}', '${row.scope}')`);
  }
  expect(sql).not.toContain("('COORDINATION'");
});
