import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { volunteerProfileSchema, volunteerRegistryQuerySchema } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { acessoDeTeste } from "./acesso-teste.js";
import { createApp } from "./app.js";

const editionId = randomUUID();
const teamId = randomUUID();
const origin = "http://localhost:5173";
const cookie = `colonia_session=${"a".repeat(43)}`;
const profile = {
  id: "vol-1",
  fullName: "Ana Clara Souza",
  birthDate: new Date("1990-04-02T00:00:00.000Z"),
  phone: "11987654321",
  street: "Rua Sigilosa",
  neighborhood: "Centro",
  streetNumber: "10",
  emergencyName: "Maria Souza Lima",
  emergencyRelationship: "irmã",
  emergencyPhone: "11911112222",
  createdAt: new Date("2026-12-05T15:00:00.000Z"),
  assignments: [{
    role: "MONITOR",
    active: true,
    edition: { id: editionId, name: "Colônia", year: 2027, status: "ACTIVE" },
    team: { name: "Cozinha" },
    classroom: null,
  }],
};

function fixture(role = "COORDINATION") {
  const queryRaw = vi.fn(async (query: { strings?: string[] }) => {
    const text = query.strings?.join(" ") ?? "";
    if (text.includes("AS total")) return [{ total: 1 }];
    return [{
      id: "vol-1", full_name: "Ana Clara Souza", name_key: "ana clara souza",
      birth_date: new Date("1990-04-02T00:00:00.000Z"), created_at: new Date("2026-12-05T15:00:00.000Z"),
      role: null, active: null, team_name: null, classroom_name: null, has_prior: false,
      street: "Rua Sigilosa", emergency_phone: "11911112222", password_hash: "segredo",
    }];
  });
  const volunteerCreate = vi.fn(async () => ({ id: "vol-novo" }));
  const userCreate = vi.fn();
  const assignmentCreate = vi.fn();
  const edition = { id: editionId, status: "ACTIVE", name: "Edição", year: 2027, startDate: new Date("2027-01-16"), endDate: new Date("2027-01-31"), ageReferenceDate: new Date("2027-01-09") };
  const acesso = acessoDeTeste(role, editionId, edition);
  const db = {
    session: { findUnique: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60_000), user: { id: "user", username: "coord", active: true, mustChangePassword: false, volunteerId: "volunteer", volunteer: { fullName: "Coordenação" } } }) },
    editionAccess: acesso.editionAccess,
    editionPermission: acesso.editionPermission,
    participation: acesso.participation,
    editionAssignment: {
      findFirst: vi.fn().mockImplementation(async ({ where }) => {
        if (where?.role === "COORDINATION") return role === "COORDINATION" ? { editionId } : null;
        if (where?.editionId) return { role, teamId: role === "KITCHEN" ? teamId : null, classroomId: role === "CLASS_COORDINATOR" ? "room" : null, edition };
        return null;
      }),
      findMany: vi.fn().mockResolvedValue([]),
      create: assignmentCreate,
    },
    edition: { findUnique: acesso.edition.findUnique, findFirst: vi.fn().mockResolvedValue({ id: editionId }) },
    team: { findFirst: vi.fn().mockImplementation(async ({ where }) => where?.id === teamId && where.editionId === editionId ? { id: teamId, name: "Cozinha", active: true } : null) },
    volunteer: {
      create: volunteerCreate,
      findMany: vi.fn().mockResolvedValue([{ id: "vol-1", fullName: "Ana Clara Souza", birthDate: new Date("1990-04-02T00:00:00.000Z"), phone: "11987654321" }]),
      findUnique: vi.fn().mockResolvedValue(profile),
    },
    user: { create: userCreate },
    auditLog: { create: vi.fn() },
    $queryRaw: queryRaw,
    $transaction: vi.fn(async (action: (tx: unknown) => Promise<unknown>) => action(db)),
  };
  return { db, queryRaw, volunteerCreate, userCreate, assignmentCreate, client: db as unknown as PrismaClient };
}

async function appFor(role = "COORDINATION") {
  const context = fixture(role);
  const app = await createApp(context.client, origin);
  return { ...context, app };
}

test("permanent volunteer query rejects unknown fields and oversized pages", () => {
  expect(volunteerRegistryQuerySchema.parse({ editionId })).toMatchObject({ editionId, sort: "name_asc", limit: 25 });
  expect(volunteerRegistryQuerySchema.parse({ editionId, q: "  Ana   Clara ", limit: "10", status: "NONE", history: "prior" })).toMatchObject({ q: "Ana Clara", limit: 10, status: "NONE", history: "prior" });
  expect(() => volunteerRegistryQuerySchema.parse({ editionId, limit: "51" })).toThrow();
  expect(() => volunteerRegistryQuerySchema.parse({ editionId, extra: "1" })).toThrow();
  expect(volunteerProfileSchema.parse({ fullName: "Ana Clara Souza" })).toMatchObject({ fullName: "Ana Clara Souza", phone: null });
  expect(() => volunteerProfileSchema.parse({ fullName: "Ana Clara Souza", birthDate: "2999-01-01" })).toThrow();
  expect(() => volunteerProfileSchema.parse({ fullName: "Ana Clara Souza", emergency: { fullName: "Maria Souza Lima", relationship: "irmã" } })).toThrow();
});

test("only coordination lists, previews and reads the permanent volunteer record", async () => {
  for (const role of ["CLASS_COORDINATOR", "KITCHEN", "FINANCE", "RECREATION", "PURCHASING", "MONITOR", "REGISTRATION"] as const) {
    const { app, queryRaw, volunteerCreate } = await appFor(role);
    try {
      expect((await app.inject({ method: "GET", url: `/api/v1/volunteers?editionId=${editionId}`, headers: { cookie } })).statusCode).toBe(403);
      expect((await app.inject({ method: "POST", url: "/api/v1/volunteers/preview", headers: { cookie, origin, "content-type": "application/json" }, payload: { fullName: "Ana Clara Souza" } })).statusCode).toBe(403);
      expect((await app.inject({ method: "POST", url: "/api/v1/volunteers", headers: { cookie, origin, "content-type": "application/json" }, payload: { fullName: "Ana Clara Souza" } })).statusCode).toBe(403);
      expect((await app.inject({ method: "GET", url: "/api/v1/volunteers/vol-1", headers: { cookie } })).statusCode).toBe(403);
      expect(queryRaw).not.toHaveBeenCalled();
      expect(volunteerCreate).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
  const anonymous = await appFor();
  try {
    expect((await anonymous.app.inject({ method: "GET", url: `/api/v1/volunteers?editionId=${editionId}` })).statusCode).toBe(401);
  } finally { await anonymous.app.close(); }
});

test("the registry starts from volunteers and hides personal data", async () => {
  const { app, queryRaw } = await appFor();
  try {
    const response = await app.inject({ method: "GET", url: `/api/v1/volunteers?editionId=${editionId}&q=%20Ana%20%20Clara&status=NONE`, headers: { cookie } });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.total).toBe(1);
    expect(body.items).toEqual([{ volunteerId: "vol-1", fullName: "Ana Clara Souza", participation: null, hasPriorParticipation: false }]);
    expect(JSON.stringify(body)).not.toContain("Rua Sigilosa");
    expect(JSON.stringify(body)).not.toContain("11911112222");
    expect(JSON.stringify(body)).not.toContain("segredo");
    const sql = queryRaw.mock.calls.map((call) => (call[0] as { strings: string[] }).strings.join(" ")).join("\n");
    expect(sql).toContain("FROM colonia.volunteers");
    expect(sql).toContain("LEFT JOIN colonia.edition_assignments");
    expect(sql).not.toContain("emergency_phone");
    expect(sql).not.toContain("password");
    expect(sql).not.toContain("colonia.users");
  } finally { await app.close(); }
});

test("permanent registration creates only the person", async () => {
  const { app, volunteerCreate, userCreate, assignmentCreate, db } = await appFor();
  try {
    const response = await app.inject({
      method: "POST", url: "/api/v1/volunteers", headers: { cookie, origin, "content-type": "application/json" },
      payload: {
        fullName: "Ana Clara Souza", birthDate: "1990-04-02", phone: "(11) 98765-4321",
        address: { street: "Rua das Flores", neighborhood: "Centro", number: "10" },
        emergency: { fullName: "Maria Souza Lima", relationship: "irmã", phone: "11911112222" },
      },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ volunteerId: "vol-novo" });
    expect(JSON.stringify(response.json())).not.toContain("temporaryPassword");
    expect(volunteerCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ fullName: "Ana Clara Souza", phone: "11987654321", street: "Rua das Flores", emergencyPhone: "11911112222" }),
    }));
    expect(userCreate).not.toHaveBeenCalled();
    expect(assignmentCreate).not.toHaveBeenCalled();
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "volunteer.registered", targetId: "vol-novo" }) }));
  } finally { await app.close(); }
});

test("preview reports probable matches without blocking a distinct homonym at the schema", async () => {
  const { app } = await appFor();
  try {
    const response = await app.inject({
      method: "POST", url: "/api/v1/volunteers/preview", headers: { cookie, origin, "content-type": "application/json" },
      payload: { fullName: "Ana Clara Souza", phone: "11987654321" },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().matches).toEqual([expect.objectContaining({ id: "vol-1", reasons: ["O nome completo e o telefone coincidem."] })]);
    expect(JSON.stringify(response.json())).not.toContain("11987654321");
  } finally { await app.close(); }
});

test("the individual record stays with coordination and the edition staff route remains available", async () => {
  const coordination = await appFor();
  try {
    const detail = await coordination.app.inject({ method: "GET", url: `/api/v1/volunteers/${randomUUID()}`, headers: { cookie } });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      fullName: "Ana Clara Souza",
      address: { street: "Rua Sigilosa" },
      emergency: { fullName: "Maria Souza Lima", phone: "11911112222" },
      participations: [expect.objectContaining({ role: "MONITOR", teamName: "Cozinha", active: true })],
    });
    expect(detail.json()).not.toHaveProperty("startedAt");
    expect(detail.json()).not.toHaveProperty("passwordHash");
    const legacy = await coordination.app.inject({
      method: "POST", url: `/api/v1/editions/${editionId}/volunteers`, headers: { cookie, origin, "content-type": "application/json" },
      payload: { fullName: "Monitor da Sala", role: "MONITOR", teamId },
    });
    expect(legacy.statusCode).toBe(201);
    expect(legacy.json()).toEqual({ volunteerId: "vol-novo" });
    expect(coordination.volunteerCreate).toHaveBeenCalled();
    expect(coordination.assignmentCreate).not.toHaveBeenCalled();
    expect(coordination.userCreate).not.toHaveBeenCalled();
  } finally { await coordination.app.close(); }

  const kitchen = await appFor("KITCHEN");
  try {
    const denied = await kitchen.app.inject({ method: "GET", url: `/api/v1/volunteers/${randomUUID()}`, headers: { cookie } });
    expect(denied.statusCode).toBe(403);
    expect(denied.body).not.toContain("Rua Sigilosa");
    expect(kitchen.db.volunteer.findUnique).not.toHaveBeenCalled();
    const staff = await kitchen.app.inject({ method: "GET", url: `/api/v1/editions/${editionId}/volunteers`, headers: { cookie } });
    expect(staff.statusCode).toBe(200);
  } finally { await kitchen.app.close(); }
});
