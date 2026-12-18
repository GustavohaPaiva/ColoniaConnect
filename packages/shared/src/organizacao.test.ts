import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  ageGroupFromRange,
  ageRangesOverlap,
  classroomInputSchema,
  findOverlappingClassroom,
  incompatibleAges,
  planFinanceTeamRemoval,
  planFiveYearClassroom,
  rotuloFaixaIdade,
  teamInputSchema,
} from "./organizacao.js";

test("idade igual é faixa válida e a sobreposição inclui os limites", () => {
  expect(classroomInputSchema.parse({ name: "5 anos", minAge: 5, maxAge: 5, capacity: 20 })).toMatchObject({ minAge: 5, maxAge: 5 });
  expect(classroomInputSchema.safeParse({ name: "Turma", minAge: 8, maxAge: 6, capacity: 10 }).success).toBe(false);
  expect(ageRangesOverlap({ minAge: 5, maxAge: 5 }, { minAge: 5, maxAge: 6 })).toBe(true);
  expect(ageRangesOverlap({ minAge: 5, maxAge: 5 }, { minAge: 6, maxAge: 6 })).toBe(false);
  expect(rotuloFaixaIdade(5, 5)).toBe("5 anos");
  expect(rotuloFaixaIdade(13, 15)).toBe("13 a 15 anos");
  expect(ageGroupFromRange(8, 8)).toBe("8");
  expect(ageGroupFromRange(13, 15)).toBe("13-15");
  const salas = [
    { id: "ativa", name: "6 anos", minAge: 6, maxAge: 6, active: true },
    { id: "inativa", name: "7 anos", minAge: 7, maxAge: 7, active: false },
  ];
  expect(findOverlappingClassroom({ minAge: 6, maxAge: 7 }, salas)?.id).toBe("ativa");
  expect(findOverlappingClassroom({ id: "ativa", minAge: 6, maxAge: 6 }, salas)).toBeNull();
  expect(findOverlappingClassroom({ minAge: 7, maxAge: 7 }, salas)).toBeNull();
  expect(incompatibleAges([5, 6, 8], 6, 7)).toEqual([5, 8]);
});

test("o nome da equipe não vem de uma lista fixa", () => {
  expect(teamInputSchema.parse({ name: "  Apoio de palco  " })).toEqual({ name: "Apoio de palco" });
  expect(teamInputSchema.safeParse({ name: "A" }).success).toBe(false);
});

test("o ajuste de 2027 só muda a turma de 5 anos quando as matrículas cabem e só remove Financeiro sem dependência", () => {
  expect(planFiveYearClassroom({ name: "5 anos", minAge: 4, maxAge: 5, ages: [5] })).toEqual({ action: "update", minAge: 5, maxAge: 5, ageGroup: "5" });
  expect(planFiveYearClassroom({ name: "5 anos", minAge: 5, maxAge: 5, ages: [] })).toMatchObject({ action: "skip", reason: "ja_ajustada" });
  expect(planFiveYearClassroom({ name: "6 anos", minAge: 6, maxAge: 6, ages: [] })).toMatchObject({ action: "skip", reason: "nome" });
  expect(planFiveYearClassroom({ name: "5 anos", minAge: 4, maxAge: 5, ages: [4, 5] })).toMatchObject({ action: "refuse", ages: [4] });
  expect(planFinanceTeamRemoval({ edition_assignments: 0, participations: 0 })).toEqual({ action: "delete" });
  expect(planFinanceTeamRemoval({ edition_assignments: 2 })).toEqual({ action: "keep", blocking: [{ table: "edition_assignments", total: 2 }] });
});

test("nenhuma rotina de produto recria turmas quando a edição está vazia", () => {
  const rotas = readFileSync(new URL("../../../apps/api/src/colony-routes.ts", import.meta.url), "utf8");
  const seed = readFileSync(new URL("../../../scripts/seed-local.ts", import.meta.url), "utf8");
  const migracao = readFileSync(new URL("../../../prisma/migrations/20261217203000_classroom_team_active/migration.sql", import.meta.url), "utf8");
  expect(rotas).not.toContain("CLASSROOM_BANDS");
  expect(rotas).not.toContain("SECTOR_TEAMS");
  expect(rotas).not.toContain("/structure");
  expect(seed).not.toContain("CLASSROOM_BANDS");
  expect(seed).not.toContain("SECTOR_TEAMS");
  expect(seed).not.toContain("Financeiro");
  expect(migracao).toContain("faixa_etaria_sobreposta");
  expect(migracao).toContain("matricula_em_turma_inativa");
  expect(migracao).not.toMatch(/DELETE\s+FROM/i);
  expect(migracao).not.toMatch(/UPDATE\s+"colonia"\."classrooms"\s+SET/i);
  const script = readFileSync(new URL("../../../scripts/ajustar-edicao-2027.ts", import.meta.url), "utf8");
  expect(script.indexOf("assertLocalPostgresUrl")).toBeLessThan(script.indexOf(".connect("));
  expect(script).toContain("aplicarAjusteEdicao2027");
});
