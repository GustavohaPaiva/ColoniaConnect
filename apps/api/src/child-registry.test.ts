import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { childRegistryQuerySchema } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { acessoDeTeste } from "./acesso-teste.js";
import { createApp } from "./app.js";

const editionId = randomUUID();
const origin = "http://localhost:5173";
const cookie = `colonia_session=${"a".repeat(43)}`;

function fixture(role = "COORDINATION", status = "ACTIVE") {
  const queryRaw = vi.fn(async (query: { strings?: string[] }) => {
    const text = query.strings?.join(" ") ?? "";
    if (text.includes("AS total")) return [{ total: 1 }];
    return [{
      id: "child-1", full_name: "Ana Clara Souza", birth_date: new Date("2019-01-16T00:00:00.000Z"), name_key: "ana clara souza",
      enrollment_id: null, enrollment_status: null, enrollment_registered_at: null, classroom_id: null, classroom_name: null,
      first_registered_at: new Date("2026-11-01T12:00:00.000Z"), registered_key: "2026-11-01T12:00:00.000Z", has_prior_confirmed: false, has_prior_enrollment: true,
      phone: "11999999999", medications: "SEGREDO-MEDICAMENTO",
    }];
  });
  const classrooms = vi.fn().mockResolvedValue([]);
  const findMany = vi.fn().mockResolvedValue([{
    id: "enrollment-1", status: "CONFIRMED", registeredAt: new Date("2027-01-02T00:00:00.000Z"),
    child: { id: "child-1", fullName: "Ana Clara Souza", birthDate: new Date("2019-01-16T00:00:00.000Z") },
    classroom: { id: "room", name: "8 anos" },
  }]);
  const edition = { id: editionId, status, name: "Edição", year: 2027, startDate: new Date("2027-01-16"), endDate: new Date("2027-01-31"), ageReferenceDate: new Date("2027-01-16") };
  const acesso = acessoDeTeste(role, editionId, edition);
  const db = {
    session: { findUnique: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60000), user: { id: "user", username: "coord", active: true, mustChangePassword: false, volunteerId: "volunteer", volunteer: { fullName: "Coordenação" } } }) },
    ...acesso,
    editionAssignment: { findFirst: vi.fn().mockImplementation(async ({ where }) => where.editionId === editionId ? { role, teamId: null, classroomId: role === "CLASS_COORDINATOR" ? "room" : null, edition } : null) },
    enrollment: { findMany, findFirst: vi.fn().mockResolvedValue(null) },
    classroom: { findFirst: vi.fn().mockResolvedValue(null), findMany: classrooms },
    $queryRaw: queryRaw,
  };
  return { db, queryRaw, findMany, classrooms, client: db as unknown as PrismaClient };
}

test("registry query rejects empty limits, inverted ages and unknown fields", () => {
  expect(childRegistryQuerySchema.parse({})).toMatchObject({ sort: "name_asc", limit: 25 });
  expect(childRegistryQuerySchema.parse({ ageGroup: "5" }).ageGroup).toBe("5");
  expect(childRegistryQuerySchema.parse({ ageGroup: " 6 e 7 " }).ageGroup).toBe("6 e 7");
  expect(childRegistryQuerySchema.parse({ q: "  Ana   Clara  ", limit: "10", status: "NONE" })).toMatchObject({ q: "Ana Clara", limit: 10, status: "NONE" });
  expect(() => childRegistryQuerySchema.parse({ limit: "51" })).toThrow();
  expect(() => childRegistryQuerySchema.parse({ ageMin: "10", ageMax: "4" })).toThrow();
  expect(() => childRegistryQuerySchema.parse({ extra: "1" })).toThrow();
});

test("global registry is coordination-only and does not expose sensitive fields", async () => {
  for (const scenario of [
    { role: "COORDINATION", cookie: "", status: 401 },
    { role: "CLASS_COORDINATOR", cookie, status: 403 },
    { role: "KITCHEN", cookie, status: 403 },
    { role: "FINANCE", cookie, status: 403 },
    { role: "REGISTRATION", cookie, status: 403 },
    { role: "MONITOR", cookie, status: 403 },
  ]) {
    const { client, queryRaw } = fixture(scenario.role);
    const app = await createApp(client, origin);
    try {
      const response = await app.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry`, headers: { cookie: scenario.cookie } });
      expect(response.statusCode).toBe(scenario.status);
      expect(queryRaw).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }

  const { client, queryRaw } = fixture();
  const app = await createApp(client, origin);
  try {
    const response = await app.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry?q=%20Ana%20%20Clara`, headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.total).toBe(1);
    expect(body.items).toEqual([expect.objectContaining({ childId: "child-1", fullName: "Ana Clara Souza", age: 8, enrollment: null, hasPriorEnrollment: true, hasPriorConfirmedParticipation: false })]);
    expect(Object.keys(body.items[0]).sort()).toEqual(["age", "birthDate", "childId", "enrollment", "firstRegisteredAt", "fullName", "hasPriorConfirmedParticipation", "hasPriorEnrollment"]);
    expect(JSON.stringify(body)).not.toContain("11999999999");
    expect(JSON.stringify(body)).not.toContain("SEGREDO-MEDICAMENTO");
    const sql = queryRaw.mock.calls.map((call) => (call[0] as { strings: string[] }).strings.join(" ")).join("\n");
    expect(sql).toContain("FROM colonia.children");
    expect(sql).toContain("LEFT JOIN colonia.enrollments");
    expect(sql).not.toContain("medications");
    expect(sql).not.toContain("guardians");
    expect(sql).not.toContain("neuro_condition");
    expect(sql).not.toContain("neuro_notes");
    expect(sql).not.toContain("street");
  } finally { await app.close(); }
});

function datasDoSql(consulta: { values?: unknown[] }): string[] {
  const saida: string[] = [];
  for (const valor of consulta.values ?? []) {
    if (valor && typeof valor === "object" && "values" in valor) saida.push(...datasDoSql(valor as { values?: unknown[] }));
    else if (typeof valor === "string") saida.push(valor);
  }
  return saida;
}

test("o filtro de faixa usa a idade gravada na turma da edição e não a faixa fixa", async () => {
  const faixa = fixture();
  faixa.classrooms.mockResolvedValue([{ minAge: 5, maxAge: 5 }]);
  const app = await createApp(faixa.client, origin);
  try {
    const resposta = await app.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry?ageGroup=5`, headers: { cookie } });
    expect(resposta.statusCode).toBe(200);
    expect(faixa.classrooms).toHaveBeenCalledWith({ where: { editionId, ageGroup: "5" }, select: { minAge: true, maxAge: true } });
    const datas = faixa.queryRaw.mock.calls.flatMap((chamada) => datasDoSql(chamada[0] as { values?: unknown[] }));
    expect(datas).toContain("2022-01-16");
    expect(datas).toContain("2021-01-17");
    expect(datas).not.toContain("2023-01-16");
  } finally { await app.close(); }

  const outra = fixture();
  outra.classrooms.mockResolvedValue([{ minAge: 5, maxAge: 5 }, { minAge: 8, maxAge: 8 }]);
  const appOutra = await createApp(outra.client, origin);
  try {
    const resposta = await appOutra.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry?ageGroup=mista`, headers: { cookie } });
    expect(resposta.statusCode).toBe(200);
    const datas = outra.queryRaw.mock.calls.flatMap((chamada) => datasDoSql(chamada[0] as { values?: unknown[] }));
    expect(datas).toContain("2022-01-16");
    expect(datas).toContain("2019-01-16");
    expect(datas).not.toContain("2021-01-16");
  } finally { await appOutra.close(); }
});

test("invalid registry parameters fail before querying and closed editions stay readable", async () => {
  const active = fixture();
  const activeApp = await createApp(active.client, origin);
  try {
    const cursor = Buffer.from(JSON.stringify({ v: 1, sort: "name_desc", id: randomUUID(), nameKey: "ana" }), "utf8").toString("base64url");
    expect((await activeApp.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry?cursor=${cursor}`, headers: { cookie } })).statusCode).toBe(400);
    expect((await activeApp.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry?limit=80`, headers: { cookie } })).statusCode).toBe(400);
    expect(active.queryRaw).not.toHaveBeenCalled();
  } finally { await activeApp.close(); }

  const closed = fixture("COORDINATION", "CLOSED");
  const closedApp = await createApp(closed.client, origin);
  try {
    expect((await closedApp.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children/registry`, headers: { cookie } })).statusCode).toBe(200);
    const created = await closedApp.inject({
      method: "POST", url: `/api/v1/editions/${editionId}/children`, headers: { cookie, origin, "content-type": "application/json" },
      payload: { fullName: "Ana Clara Souza", birthDate: "2019-01-16", guardian: { fullName: "Maria Souza Silva", relationship: "mãe", phone: "11987654321" } },
    });
    expect(created.statusCode).toBe(409);
  } finally { await closedApp.close(); }
});

test("class coordinator cannot create children and the edition list keeps the occurrence contract", async () => {
  const blocked = fixture("CLASS_COORDINATOR");
  const blockedApp = await createApp(blocked.client, origin);
  try {
    const created = await blockedApp.inject({
      method: "POST", url: `/api/v1/editions/${editionId}/children`, headers: { cookie, origin, "content-type": "application/json" },
      payload: { fullName: "Ana Clara Souza", birthDate: "2019-01-16", guardian: { fullName: "Maria Souza Silva", relationship: "mãe", phone: "11987654321" } },
    });
    const preview = await blockedApp.inject({
      method: "POST", url: `/api/v1/editions/${editionId}/children/preview`, headers: { cookie, origin, "content-type": "application/json" },
      payload: { fullName: "Ana Clara Souza", birthDate: "2019-01-16", guardianNames: [] },
    });
    expect(created.statusCode).toBe(403);
    expect(preview.statusCode).toBe(403);
    const list = await blockedApp.inject({ method: "GET", url: `/api/v1/editions/${editionId}/children`, headers: { cookie } });
    expect(list.statusCode).toBe(200);
    expect(list.json()[0]).toMatchObject({ enrollmentId: "enrollment-1", status: "CONFIRMED", fullName: "Ana Clara Souza" });
    expect(blocked.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { editionId, classroomId: { in: ["room"] } } }));
    expect(JSON.stringify(list.json())).not.toContain("medication");
  } finally { await blockedApp.close(); }
});
