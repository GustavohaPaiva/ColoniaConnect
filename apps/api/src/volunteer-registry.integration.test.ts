import { afterAll, beforeAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { VolunteerRegistryPage } from "@colonia/shared";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const enabled = Boolean(process.env.TEST_DATABASE_URL);
const it = enabled ? test : test.skip;

type Context = {
  db: PrismaClient;
  app: FastifyInstance;
  suffix: string;
  phone: string;
  editionA: string;
  editionB: string;
  kitchenA: string;
  coord: string;
  kitchen: string;
  post: (path: string, payload: object, cookie: string) => Promise<any>;
  get: (path: string, cookie: string) => Promise<any>;
};

const ctx = {} as Context;

beforeAll(async () => {
  if (!enabled) return;
  ctx.db = connectDatabase(process.env.TEST_DATABASE_URL);
  ctx.app = await createApp(ctx.db, origin, { authMax: 200 });
  ctx.suffix = randomUUID().slice(0, 8);
  ctx.phone = `11${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`.slice(0, 11);
  const passwordHash = await hashPassword(`senha-local-${ctx.suffix}-ok`);
  ctx.post = (path, payload, cookie) => ctx.app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.get = (path, cookie) => ctx.app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  async function login(username: string) {
    const response = await ctx.post("auth/login", { username, password: `senha-local-${ctx.suffix}-ok` }, "");
    expect(response.statusCode).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0];
  }
  async function user(username: string, fullName: string) {
    return ctx.db.user.create({ data: { username: `${username}-${ctx.suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }
  const [editionA, editionB] = await Promise.all([0, 1].map((index) => ctx.db.edition.create({ data: {
    name: `Voluntários ${ctx.suffix} ${index}`, year: 2400 + index, status: "ACTIVE",
    startDate: new Date("2027-01-16T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z"),
  } })));
  ctx.editionA = editionA.id;
  ctx.editionB = editionB.id;
  const [coordination, kitchen] = await Promise.all([user("coordv", "Coordenação Voluntários"), user("cozv", "Cozinha Voluntários")]);
  ctx.coord = await login(coordination.username);
  ctx.kitchen = await login(kitchen.username);
  for (const editionId of [ctx.editionA, ctx.editionB]) {
    await ctx.db.editionAssignment.create({ data: { editionId, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(ctx.db, editionId, coordination.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(ctx.db, editionId);
  }
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: ctx.editionA, name: "Cozinha" } });
  ctx.kitchenA = kitchenTeam.id;
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionA, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id } });
  await concederAcessoDePapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN");
}, 60_000);

afterAll(async () => {
  if (!enabled) return;
  await ctx.app.close();
  await ctx.db.$disconnect();
});

it("keeps a permanent volunteer independent from editions, accounts and duplicate people", async () => {
  const created = await ctx.post("volunteers", {
    fullName: `Helena Duarte ${ctx.suffix}`,
    birthDate: "1988-03-04",
    phone: ctx.phone,
    address: { street: "Rua Sigilosa do Teste", neighborhood: "Centro", number: "12" },
    emergency: { fullName: "Paulo Duarte Lima", relationship: "irmão", phone: ctx.phone.slice(0, 2) + "9" + ctx.phone.slice(3) },
  }, ctx.coord);
  expect(created.statusCode, created.body).toBe(201);
  const volunteerId = created.json().volunteerId as string;
  expect(created.json()).not.toHaveProperty("temporaryPassword");
  expect(await ctx.db.editionAssignment.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.user.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.auditLog.count({ where: { action: "volunteer.registered", targetId: volunteerId } })).toBe(1);

  const preview = await ctx.post("volunteers/preview", { fullName: `Helena Duarte ${ctx.suffix}`, phone: ctx.phone }, ctx.coord);
  expect(preview.statusCode).toBe(200);
  expect(preview.json().matches).toEqual([expect.objectContaining({ id: volunteerId, reasons: ["O nome completo e o telefone coincidem."] })]);
  const homonym = await ctx.post("volunteers", { fullName: `Helena Duarte ${ctx.suffix}`, phone: `${ctx.phone.slice(0, 6)}00000`.slice(0, 11) }, ctx.coord);
  expect(homonym.statusCode).toBe(201);
  expect(homonym.json().volunteerId).not.toBe(volunteerId);
  const phoneOnly = await ctx.post("volunteers/preview", { fullName: "Outra Pessoa Distinta", phone: ctx.phone }, ctx.coord);
  expect(phoneOnly.json().matches.map((item: { id: string }) => item.id)).toContain(volunteerId);

  const legacy = await ctx.post(`editions/${ctx.editionA}/volunteers`, { fullName: `Monitor Legado ${ctx.suffix}`, role: "MONITOR", teamId: ctx.kitchenA }, ctx.coord);
  expect(legacy.statusCode).toBe(201);
  const legacyId = legacy.json().volunteerId as string;
  expect(await ctx.db.editionAssignment.count({ where: { volunteerId: legacyId, editionId: ctx.editionA, role: "MONITOR" } })).toBe(0);
  expect(await ctx.db.participation.count({ where: { volunteerId: legacyId } })).toBe(0);
  expect(await ctx.db.user.count({ where: { volunteerId: legacyId } })).toBe(0);
  expect(await ctx.db.editionAccess.count({ where: { volunteerId: legacyId } })).toBe(0);

  const listed = await ctx.get(`volunteers?editionId=${ctx.editionA}&q=${encodeURIComponent(`Helena Duarte ${ctx.suffix}`)}&status=NONE`, ctx.coord);
  expect(listed.statusCode).toBe(200);
  const page = listed.json() as VolunteerRegistryPage;
  expect(page.total).toBe(2);
  expect(page.items.every((item) => item.participation === null)).toBe(true);
  expect(JSON.stringify(page)).not.toContain("Rua Sigilosa do Teste");
  expect(JSON.stringify(page)).not.toContain("Paulo Duarte Lima");

  const denied = await ctx.get(`volunteers/${volunteerId}`, ctx.kitchen);
  expect(denied.statusCode).toBe(403);
  expect(denied.body).not.toContain("Rua Sigilosa do Teste");
  const detail = await ctx.get(`volunteers/${volunteerId}`, ctx.coord);
  expect(detail.statusCode).toBe(200);
  expect(detail.json()).toMatchObject({
    id: volunteerId,
    birthDate: "1988-03-04",
    address: { street: "Rua Sigilosa do Teste", number: "12" },
    emergency: { fullName: "Paulo Duarte Lima" },
    participations: [],
  });
  expect(detail.json()).not.toHaveProperty("startedAt");
  expect(detail.json()).not.toHaveProperty("endedAt");
});

it("filters, sorts and pages one row per person across editions", async () => {
  const names = ["Ana Alfa", "Bruno Beta", "Caio Gama"].map((name) => `${name} ${ctx.suffix}`);
  const ids: string[] = [];
  for (const [index, fullName] of names.entries()) {
    const response = await ctx.post("volunteers", { fullName, birthDate: `198${index}-01-0${index + 1}` }, ctx.coord);
    expect(response.statusCode).toBe(201);
    ids.push(response.json().volunteerId);
  }
  const recreation = await ctx.db.team.findFirstOrThrow({ where: { editionId: ctx.editionB, name: "Recreação" } });
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionA, volunteerId: ids[0], role: "MONITOR", teamId: ctx.kitchenA, active: true } });
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionB, volunteerId: ids[0], role: "RECREATION", teamId: recreation.id, active: false } });
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionA, volunteerId: ids[1], role: "MONITOR", teamId: ctx.kitchenA, active: false } });

  const combined = await ctx.get(`volunteers?editionId=${ctx.editionA}&q=${encodeURIComponent(ctx.suffix)}&role=MONITOR&teamId=${ctx.kitchenA}&status=ACTIVE&history=prior&sort=name_asc`, ctx.coord);
  expect(combined.statusCode).toBe(200);
  const matched = combined.json() as VolunteerRegistryPage;
  expect(matched.total).toBe(1);
  expect(matched.items).toEqual([expect.objectContaining({
    volunteerId: ids[0],
    hasPriorParticipation: true,
    participation: { role: "MONITOR", active: true, teamName: "Cozinha", classroomName: null },
  })]);

  const absent = await ctx.get(`volunteers?editionId=${ctx.editionB}&q=${encodeURIComponent(`Caio Gama ${ctx.suffix}`)}&status=NONE`, ctx.coord);
  expect(absent.json().items[0]).toMatchObject({ volunteerId: ids[2], participation: null, hasPriorParticipation: false });

  const seen: string[] = [];
  let cursor = "";
  for (let page = 0; page < 4; page += 1) {
    const response = await ctx.get(`volunteers?editionId=${ctx.editionA}&q=${encodeURIComponent(ctx.suffix)}&sort=name_asc&limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, ctx.coord);
    expect(response.statusCode).toBe(200);
    const body = response.json() as VolunteerRegistryPage;
    if (!body.items.length) break;
    seen.push(body.items[0].fullName);
    cursor = body.nextCursor ?? "";
    if (!cursor) break;
  }
  const ordered = seen.filter((name) => names.includes(name));
  expect(ordered).toEqual(names);
  const descending = await ctx.get(`volunteers?editionId=${ctx.editionA}&q=${encodeURIComponent(`Ana Alfa ${ctx.suffix}`)}&sort=name_desc`, ctx.coord);
  expect(descending.json().items[0].fullName).toBe(names[0]);
  const byBirth = await ctx.get(`volunteers?editionId=${ctx.editionA}&q=${encodeURIComponent(ctx.suffix)}&sort=birth_asc&limit=1`, ctx.coord);
  expect(byBirth.json().items[0].volunteerId).toBe(ids[0]);

  const detail = await ctx.get(`volunteers/${ids[0]}`, ctx.coord);
  expect(detail.json().participations).toEqual([
    expect.objectContaining({ edition: expect.objectContaining({ id: ctx.editionB }), role: "RECREATION", active: false, teamName: "Recreação" }),
    expect.objectContaining({ edition: expect.objectContaining({ id: ctx.editionA }), role: "MONITOR", active: true, teamName: "Cozinha" }),
  ]);
  const staff = await ctx.get(`editions/${ctx.editionA}/volunteers`, ctx.kitchen);
  expect(staff.statusCode).toBe(200);
  expect(staff.json().some((item: { volunteerId: string }) => item.volunteerId === ids[0])).toBe(true);
});
