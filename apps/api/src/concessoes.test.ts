import { expect, test } from "vitest";
import { coordinationGrants } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { erroDeTabelaDePermissoesAusente, grantsForAssignment } from "./concessoes.js";

const vinculo = { role: "KITCHEN", editionId: "edicao", volunteerId: "pessoa" };

function p2021(table: string) {
  return Object.assign(new Error(`The table \`${table}\` does not exist in the current database.`), {
    code: "P2021",
    meta: { table, modelName: table },
  });
}

function cliente(parcial: Record<string, unknown>) {
  return parcial as unknown as PrismaClient;
}

test("ausência ou falha da consulta não restaura a matriz antiga", async () => {
  expect(erroDeTabelaDePermissoesAusente(p2021("colonia.edition_permissions"))).toBe(true);
  expect(erroDeTabelaDePermissoesAusente(p2021("colonia.edition_permission_classrooms"))).toBe(false);
  expect(erroDeTabelaDePermissoesAusente(p2021("colonia.edition_permission_teams"))).toBe(false);
  expect(erroDeTabelaDePermissoesAusente(Object.assign(new Error("timeout"), { code: "P1001" }))).toBe(false);

  const ausente = cliente({
    editionPermission: { findMany: async () => { throw p2021("colonia.edition_permissions"); } },
    $queryRaw: async () => [{ regclass: null }],
  });
  await expect(grantsForAssignment(ausente, vinculo)).rejects.toMatchObject({ code: "P2021" });

  const tabelaExiste = cliente({
    editionPermission: { findMany: async () => { throw p2021("colonia.edition_permissions"); } },
    $queryRaw: async () => [{ regclass: "colonia.edition_permissions" }],
  });
  await expect(grantsForAssignment(tabelaExiste, vinculo)).rejects.toMatchObject({ code: "P2021" });

  const junção = cliente({
    editionPermission: { findMany: async () => { throw p2021("colonia.edition_permission_classrooms"); } },
    $queryRaw: async () => [{ regclass: null }],
  });
  await expect(grantsForAssignment(junção, vinculo)).rejects.toMatchObject({ code: "P2021" });

  const queda = cliente({
    editionPermission: { findMany: async () => { throw new Error("connection reset"); } },
    $queryRaw: async () => [{ regclass: null }],
  });
  await expect(grantsForAssignment(queda, vinculo)).rejects.toThrow("connection reset");

  const sondaFalha = cliente({
    editionPermission: { findMany: async () => { throw p2021("colonia.edition_permissions"); } },
    $queryRaw: async () => { throw new Error("permission denied"); },
  });
  await expect(grantsForAssignment(sondaFalha, vinculo)).rejects.toMatchObject({ code: "P2021" });
});

test("linha gravada prevalece e lista vazia não restaura o cargo", async () => {
  const estreita = cliente({
    editionPermission: {
      findMany: async () => [{ permission: "kitchen:read", scopeKind: "ALL", classrooms: [], teams: [] }],
    },
  });
  expect(await grantsForAssignment(estreita, vinculo)).toEqual([
    { permission: "kitchen:read", scope: "all", classroomIds: [], teamIds: [] },
  ]);

  const vazia = cliente({ editionPermission: { findMany: async () => [] } });
  expect(await grantsForAssignment(vazia, vinculo)).toEqual([]);

  let consultou = false;
  const coordenacao = cliente({ editionPermission: { findMany: async () => { consultou = true; return []; } } });
  expect(await grantsForAssignment(coordenacao, { ...vinculo, role: "COORDINATION" })).toEqual(coordinationGrants());
  expect(consultou).toBe(false);

  expect(await grantsForAssignment(cliente({}), vinculo)).toEqual([]);
});
