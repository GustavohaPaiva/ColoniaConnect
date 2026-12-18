import { expect, test } from "vitest";
import type { PrismaClient } from "./generated/client.js";
import { resolverAcesso } from "./acesso-edicao.js";

const editionId = "11111111-1111-4111-8111-111111111111";
const edition = {
  id: editionId,
  status: "ACTIVE",
  name: "Colônia",
  year: 2027,
  startDate: new Date("2027-01-16T00:00:00.000Z"),
  endDate: new Date("2027-01-31T00:00:00.000Z"),
  ageReferenceDate: new Date("2027-01-16T00:00:00.000Z"),
};

function cliente(parcial: Record<string, unknown>) {
  return parcial as unknown as PrismaClient;
}

test("vínculo antigo sem linha de acesso não autoriza", async () => {
  const db = cliente({
    editionAccess: { findUnique: async () => null },
    editionAssignment: { findFirst: async () => ({ role: "COORDINATION", active: true, classroomId: null, teamId: null }) },
    edition: { findUnique: async () => edition },
  });
  expect(await resolverAcesso(db, "pessoa", editionId)).toBeNull();
});

test("acesso revogado não volta pelo vínculo ativo", async () => {
  const db = cliente({
    editionAccess: { findUnique: async () => ({ active: false, kind: "OPERATIONAL" }) },
    editionAssignment: { findFirst: async () => ({ role: "CLASS_COORDINATOR", active: true, classroomId: "sala", teamId: null }) },
    edition: { findUnique: async () => edition },
    editionPermission: { findMany: async () => [{ permission: "classrooms:read", scopeKind: "ALL", classrooms: [], teams: [] }] },
  });
  expect(await resolverAcesso(db, "pessoa", editionId)).toBeNull();
});

test("falha ao consultar permissões não concede módulo", async () => {
  const db = cliente({
    editionAccess: { findUnique: async () => ({ active: true, kind: "OPERATIONAL" }) },
    edition: { findUnique: async () => edition },
    participation: { findMany: async () => [] },
    editionPermission: { findMany: async () => { throw new Error("consulta indisponível"); } },
  });
  await expect(resolverAcesso(db, "pessoa", editionId)).rejects.toThrow("consulta indisponível");
});

test("lista vazia de permissões permanece vazia", async () => {
  const db = cliente({
    editionAccess: { findUnique: async () => ({ active: true, kind: "OPERATIONAL" }) },
    edition: { findUnique: async () => edition },
    participation: { findMany: async () => [] },
    editionPermission: { findMany: async () => [] },
  });
  const entrada = await resolverAcesso(db, "pessoa", editionId);
  expect(entrada?.grants).toEqual([]);
});
