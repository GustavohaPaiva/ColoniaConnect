import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { coordinatorRoles, effectiveReach, legacyGrants, permissionCatalog } from "./permissions.js";
import {
  FINANCE_TEAM_NAME,
  activeCoordinatorConflicts,
  assertLocalPostgresUrl,
  copyLegacyAssignments,
  editionAccessKinds,
  financeTeamCodeDependencies,
  financeTeamDependencyCountSql,
  financeTeamDependencySources,
  isFinanceTeamName,
  participationBackfillSql,
  participationFunctionLabels,
  participationFunctions,
  unionParticipationLinks,
  type LegacyAssignment,
} from "./participation.js";

const migrationPath = new URL("../../../prisma/migrations/20261217190000_participations_and_edition_access/migration.sql", import.meta.url);
const migrationSql = readFileSync(migrationPath, "utf8");

function vinculo(partial: Partial<LegacyAssignment> & Pick<LegacyAssignment, "role" | "volunteerId">): LegacyAssignment {
  return {
    editionId: "edicao",
    classroomId: null,
    teamId: null,
    teamName: null,
    active: true,
    hasUser: false,
    ...partial,
  };
}

test("as funções da participação são as quatro aprovadas", () => {
  expect(participationFunctions).toEqual(["COORDINATOR", "SUPPORT", "MONITOR", "VOLUNTEER"]);
  expect(participationFunctionLabels).toEqual({
    COORDINATOR: "Coordenador",
    SUPPORT: "Apoio",
    MONITOR: "Monitor",
    VOLUNTEER: "Voluntário",
  });
  expect(editionAccessKinds).toEqual(["OPERATIONAL", "COORDINATION"]);
  expect(FINANCE_TEAM_NAME).toBe("Financeiro");
  expect(isFinanceTeamName(" Financeiro ")).toBe(true);
  expect(isFinanceTeamName("FINANCEIRO")).toBe(true);
  expect(isFinanceTeamName("Cozinha")).toBe(false);
  expect(isFinanceTeamName(null)).toBe(false);
});

test("cada edição guarda a própria função e o acesso não herda a edição anterior", () => {
  const copiado = copyLegacyAssignments([
    vinculo({ editionId: "2027", volunteerId: "gustavo", role: "RECREATION", teamId: "recreacao", teamName: "Recreação", hasUser: true }),
    vinculo({ editionId: "2026", volunteerId: "gustavo", role: "CLASS_COORDINATOR", classroomId: "dez", hasUser: true }),
  ]);
  expect(copiado.conflicts).toEqual([]);
  expect(copiado.participations).toEqual([
    { editionId: "2027", volunteerId: "gustavo", participationFunction: "COORDINATOR", classroomId: null, teamId: "recreacao", active: true },
    { editionId: "2026", volunteerId: "gustavo", participationFunction: "COORDINATOR", classroomId: "dez", teamId: null, active: true },
  ]);
  expect(copiado.accesses).toEqual([
    { editionId: "2027", volunteerId: "gustavo", kind: "OPERATIONAL", active: true },
    { editionId: "2026", volunteerId: "gustavo", kind: "OPERATIONAL", active: true },
  ]);
  expect(unionParticipationLinks("2027", copiado.participations)).toEqual({ classroomIds: [], teamIds: ["recreacao"] });
});

test("coordenação, financeiro e monitor seguem regras diferentes de participação e acesso", () => {
  const copiado = copyLegacyAssignments([
    vinculo({ volunteerId: "coord", role: "COORDINATION", hasUser: true }),
    vinculo({ volunteerId: "fin", role: "FINANCE", teamId: "fin", teamName: "Financeiro", hasUser: true }),
    vinculo({ volunteerId: "monitor", role: "MONITOR", classroomId: "dez", teamId: "cozinha", teamName: "Cozinha" }),
    vinculo({ volunteerId: "monitor-conta", role: "MONITOR", classroomId: "onze", hasUser: true }),
    vinculo({ volunteerId: "matricula", role: "REGISTRATION" }),
    vinculo({ volunteerId: "sem-turma", role: "CLASS_COORDINATOR", hasUser: true }),
    vinculo({ volunteerId: "cozinha-errada", role: "KITCHEN", teamId: "fin", teamName: " Financeiro ", hasUser: true }),
  ]);
  expect(copiado.participations.map((item) => [item.volunteerId, item.participationFunction, item.classroomId, item.teamId])).toEqual([
    ["monitor", "MONITOR", "dez", null],
    ["monitor", "MONITOR", null, "cozinha"],
    ["monitor-conta", "MONITOR", "onze", null],
  ]);
  expect(copiado.accesses).toEqual([
    { editionId: "edicao", volunteerId: "coord", kind: "COORDINATION", active: true },
    { editionId: "edicao", volunteerId: "fin", kind: "OPERATIONAL", active: true },
    { editionId: "edicao", volunteerId: "monitor-conta", kind: "OPERATIONAL", active: true },
    { editionId: "edicao", volunteerId: "sem-turma", kind: "OPERATIONAL", active: true },
    { editionId: "edicao", volunteerId: "cozinha-errada", kind: "OPERATIONAL", active: true },
  ]);
  expect(JSON.stringify(copiado)).not.toContain("finance:read");
  expect(legacyGrants("FINANCE").some((grant) => grant.permission === "finance:read")).toBe(true);
  expect(legacyGrants("COORDINATION")).toHaveLength(permissionCatalog.length);
});

test("só um coordenador ativo ocupa o mesmo destino", () => {
  const ativo = vinculo({ volunteerId: "a", role: "KITCHEN", teamId: "cozinha", teamName: "Cozinha", hasUser: true });
  const outro = vinculo({ volunteerId: "b", role: "PURCHASING", teamId: "cozinha", teamName: "Cozinha", hasUser: true });
  expect(activeCoordinatorConflicts(copyLegacyAssignments([ativo, outro]).participations)).toEqual([{ destination: "team", id: "cozinha" }]);
  const inativo = vinculo({ volunteerId: "c", role: "KITCHEN", teamId: "cozinha", teamName: "Cozinha", active: false, hasUser: true });
  expect(copyLegacyAssignments([inativo, outro]).conflicts).toEqual([]);
  const salas = copyLegacyAssignments([
    vinculo({ volunteerId: "d", role: "CLASS_COORDINATOR", classroomId: "dez", hasUser: true }),
    vinculo({ volunteerId: "e", role: "CLASS_COORDINATOR", classroomId: "onze", hasUser: true }),
  ]);
  expect(salas.conflicts).toEqual([]);
  expect(salas.participations).toHaveLength(2);
});

test("a abrangência própria atual continua no vínculo único e a união fica por edição", () => {
  const grant = legacyGrants("CLASS_COORDINATOR").find((item) => item.permission === "attendance:write");
  expect(grant).toBeTruthy();
  expect(effectiveReach(grant!, { classroomId: "sala", teamId: null }).classrooms).toEqual(["sala"]);
  expect(unionParticipationLinks("edicao", [
    { editionId: "edicao", classroomId: "sala", teamId: null, active: true },
    { editionId: "edicao", classroomId: null, teamId: "recreacao", active: true },
    { editionId: "edicao", classroomId: "inativa", teamId: null, active: false },
    { editionId: "outra", classroomId: "alheia", teamId: "alheia", active: true },
  ])).toEqual({ classroomIds: ["sala"], teamIds: ["recreacao"] });
});

test("a migração cria a estrutura e copia sem alterar os registros antigos", () => {
  expect(migrationSql).toContain("CREATE TYPE \"colonia\".\"ParticipationFunction\" AS ENUM ('COORDINATOR', 'SUPPORT', 'MONITOR', 'VOLUNTEER')");
  expect(migrationSql).toContain("CREATE TYPE \"colonia\".\"EditionAccessKind\" AS ENUM ('OPERATIONAL', 'COORDINATION')");
  expect(migrationSql).toContain("participations_one_active_classroom_coordinator");
  expect(migrationSql).toContain("participations_one_active_team_coordinator");
  expect(migrationSql).toContain("participations_volunteer_classroom_key");
  expect(migrationSql).toContain("participations_volunteer_team_key");
  expect(migrationSql).toContain("participations_one_destination_check");
  expect(migrationSql).toContain("edition_access_revocation_check");
  expect(migrationSql).toContain("financeiro_nao_e_equipe");
  expect(migrationSql).toContain("participacao_coordenador_duplicado");
  expect(migrationSql).toContain("lower(btrim(name)) = 'financeiro'");
  expect(migrationSql).toContain("lower(btrim(coalesce(team.\"name\", ''))) <> 'financeiro'");
  expect(migrationSql).not.toMatch(/UPDATE\s+"colonia"/);
  expect(migrationSql).not.toMatch(/DELETE\s+FROM/);
  expect(migrationSql).not.toMatch(/DROP\s+TABLE/);
  expect(migrationSql).not.toMatch(/INSERT\s+INTO\s+"colonia"\."edition_permissions"/);
  const backfill = participationBackfillSql(migrationSql);
  const mappedAt = backfill.indexOf('INSERT INTO "mapped_participation"');
  expect(mappedAt).toBeGreaterThan(backfill.indexOf('INSERT INTO "colonia"."edition_access"'));
  expect(backfill.slice(0, mappedAt)).toContain(coordinatorRoles.map((role) => `'${role}'`).join(", "));
  const mapped = backfill.slice(mappedAt);
  expect(mapped).toContain("'CLASS_COORDINATOR'");
  expect(mapped).toContain("'KITCHEN'");
  expect(mapped).toContain("'PURCHASING'");
  expect(mapped).toContain("'RECREATION'");
  expect(mapped).toContain("'MONITOR'");
  expect(mapped).not.toContain("'COORDINATION'");
  expect(mapped).not.toContain("'FINANCE'");
  expect(mapped).not.toContain("'REGISTRATION'");
  expect(backfill).toContain('FROM "colonia"."edition_assignments"');
});

test("a consulta da equipe Financeiro só lê e só aceita Postgres local", () => {
  expect(() => assertLocalPostgresUrl("postgresql://usuario:senha@example.com:5432/postgres")).toThrow(/localhost/);
  expect(assertLocalPostgresUrl("postgresql://postgres:postgres@127.0.0.1:55498/colonia").hostname).toBe("127.0.0.1");
  const sql = financeTeamDependencyCountSql(financeTeamDependencySources.map((source) => source.table));
  expect(sql.startsWith("SELECT ")).toBe(true);
  for (const source of financeTeamDependencySources) expect(sql).toContain(`"colonia"."${source.table}"`);
  expect(sql).not.toMatch(/DELETE|UPDATE|INSERT|DROP|TRUNCATE|ALTER/i);
  expect(financeTeamCodeDependencies.length).toBeGreaterThan(0);
  const script = readFileSync(new URL("../../../scripts/dependencias-equipe-financeiro.ts", import.meta.url), "utf8");
  expect(script.indexOf("assertLocalPostgresUrl")).toBeGreaterThan(-1);
  expect(script.indexOf("assertLocalPostgresUrl")).toBeLessThan(script.indexOf(".connect("));
  expect(script).toContain("remocao_nao_executada");
  expect(script).not.toMatch(/DELETE\s+FROM|INSERT\s+INTO|DROP\s+|TRUNCATE|ALTER\s+/i);
});
