import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { legacyMigrationRows, type PermissionGrant } from "@colonia/shared";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel, salvarConcessoes } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const enabled = Boolean(process.env.TEST_DATABASE_URL);
const it = enabled ? test : test.skip;
const migrationSql = readFileSync(new URL("../../../prisma/migrations/20261216210000_edition_permissions/migration.sql", import.meta.url), "utf8");
const backfill = migrationSql.slice(migrationSql.indexOf('INSERT INTO "colonia"."edition_permissions"')).trim().replace(/;$/, "");

function backfillDaEdicao(editionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(editionId)) throw new Error("A cópia de teste precisa de uma edição identificada.");
  const marcado = "WHERE NOT EXISTS (";
  if (!backfill.includes(marcado)) throw new Error("A cópia de teste não encontrou o filtro da migração.");
  return backfill.replace(marcado, `WHERE assignment."edition_id" = '${editionId}'::uuid AND NOT EXISTS (`);
}

type Context = {
  db: PrismaClient;
  app: FastifyInstance;
  suffix: string;
  editionId: string;
  otherEditionId: string;
  sixId: string;
  eightId: string;
  kitchenTeamId: string;
  coord: string;
  coordUserId: string;
  candidateVolunteerId: string;
  delegate: string;
  delegateVolunteerId: string;
  kitchen: string;
  finance: string;
  purchasing: string;
  reporter: string;
  childSix: string;
  childEight: string;
  post: (path: string, payload: object, cookie: string) => Promise<any>;
  put: (path: string, payload: object, cookie: string) => Promise<any>;
  get: (path: string, cookie: string) => Promise<any>;
};

const ctx = {} as Context;

function concessao(permission: PermissionGrant["permission"], scope: PermissionGrant["scope"] = "all", classroomIds: string[] = []): PermissionGrant {
  return { permission, scope, classroomIds, teamIds: [] };
}

beforeAll(async () => {
  if (!enabled) return;
  ctx.db = connectDatabase(process.env.TEST_DATABASE_URL);
  ctx.app = await createApp(ctx.db, origin, { authMax: 200, now: () => new Date("2026-12-17T15:00:00.000Z") });
  ctx.suffix = randomUUID().slice(0, 8);
  const password = `senha-local-${ctx.suffix}-ok`;
  const passwordHash = await hashPassword(password);
  ctx.post = (path, payload, cookie) => ctx.app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.put = (path, payload, cookie) => ctx.app.inject({ method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.get = (path, cookie) => ctx.app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  async function login(username: string, current = password) {
    const response = await ctx.post("auth/login", { username, password: current }, "");
    expect(response.statusCode, response.body).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0];
  }
  async function user(username: string, fullName: string) {
    return ctx.db.user.create({ data: { username: `${username}-${ctx.suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }

  const edition = await ctx.db.edition.create({ data: {
    name: `Permissões ${ctx.suffix}`, year: 2091, status: "ACTIVE",
    startDate: new Date("2091-01-01T00:00:00.000Z"), endDate: new Date("2091-12-31T00:00:00.000Z"), ageReferenceDate: new Date("2091-01-16T00:00:00.000Z"),
  } });
  const other = await ctx.db.edition.create({ data: {
    name: `Outra permissão ${ctx.suffix}`, year: 2092, status: "ACTIVE",
    startDate: new Date("2092-01-01T00:00:00.000Z"), endDate: new Date("2092-12-31T00:00:00.000Z"), ageReferenceDate: new Date("2092-01-16T00:00:00.000Z"),
  } });
  ctx.editionId = edition.id;
  ctx.otherEditionId = other.id;
  const coordination = await user("coord-perm", "Coordenação Permissões");
  ctx.coordUserId = coordination.id;
  ctx.coord = await login(coordination.username);
  await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
  await ctx.db.editionAssignment.create({ data: { editionId: other.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
  await concederAcessoDePapel(ctx.db, edition.id, coordination.volunteerId, "COORDINATION");
  await concederAcessoDePapel(ctx.db, other.id, coordination.volunteerId, "COORDINATION");
  await montarEstruturaDeTeste(ctx.db, edition.id);
  await montarEstruturaDeTeste(ctx.db, other.id);
  await ctx.db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date("2091-06-16T00:00:00.000Z") } });
  const six = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: edition.id, ageGroup: "6" } });
  const eight = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: edition.id, ageGroup: "8" } });
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
  ctx.sixId = six.id;
  ctx.eightId = eight.id;
  ctx.kitchenTeamId = kitchenTeam.id;

  const historicos = await Promise.all(legacyMigrationRows()
    .map((row) => row.role)
    .filter((role, index, roles) => roles.indexOf(role) === index)
    .map(async (role) => {
      const volunteer = await ctx.db.volunteer.create({ data: { fullName: `Histórico ${role} ${ctx.suffix}` } });
      await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: volunteer.id, role: role as "MONITOR" } });
      return { role, volunteerId: volunteer.id };
    }));
  await ctx.db.$executeRawUnsafe(backfillDaEdicao(edition.id));
  const copiadas = await ctx.db.editionPermission.findMany({
    where: { editionId: edition.id, volunteerId: { in: historicos.map((item) => item.volunteerId) } },
    select: { volunteerId: true, permission: true, scopeKind: true },
  });
  const porPessoa = new Map(historicos.map((item) => [item.volunteerId, item.role]));
  const obtido = copiadas.map((row) => ({ role: porPessoa.get(row.volunteerId), permission: row.permission, scope: row.scopeKind })).sort((a, b) => `${a.role}:${a.permission}`.localeCompare(`${b.role}:${b.permission}`));
  const esperado = legacyMigrationRows().map((row) => ({ role: row.role, permission: row.permission, scope: row.scope })).sort((a, b) => `${a.role}:${a.permission}`.localeCompare(`${b.role}:${b.permission}`));
  expect(obtido).toEqual(esperado);
  expect(await ctx.db.editionPermission.count({ where: { volunteerId: coordination.volunteerId } })).toBe(0);

  const posterior = await ctx.db.volunteer.create({ data: { fullName: `Posterior ${ctx.suffix}` } });
  await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: posterior.id, role: "KITCHEN", teamId: kitchenTeam.id } });
  expect(await ctx.db.editionPermission.count({ where: { volunteerId: posterior.id } })).toBe(0);
  const parcial = await ctx.db.volunteer.create({ data: { fullName: `Parcial ${ctx.suffix}` } });
  await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: parcial.id, role: "KITCHEN", teamId: kitchenTeam.id } });
  await salvarConcessoes(ctx.db, edition.id, parcial.id, [concessao("schedule:read", "own")]);
  await ctx.db.$executeRawUnsafe(backfillDaEdicao(edition.id));
  const mantida = await ctx.db.editionPermission.findMany({ where: { volunteerId: parcial.id }, select: { permission: true, scopeKind: true } });
  expect(mantida).toEqual([{ permission: "schedule:read", scopeKind: "OWN" }]);

  const [candidate, delegate, kitchen, finance, purchasing, reporter] = await Promise.all([
    user("candidato-perm", "Candidato Permissões"),
    user("delegado-perm", "Delegado Permissões"),
    user("cozinha-perm", "Cozinha Permissões"),
    user("fin-perm", "Financeiro Permissões"),
    user("compras-perm", "Compras Permissões"),
    user("relatorio-perm", "Relatório Permissões"),
  ]);
  ctx.candidateVolunteerId = candidate.volunteerId;
  ctx.delegateVolunteerId = delegate.volunteerId;
  await ctx.db.editionAssignment.createMany({ data: [
    { editionId: edition.id, volunteerId: candidate.volunteerId, role: "MONITOR", classroomId: six.id },
    { editionId: edition.id, volunteerId: delegate.volunteerId, role: "CLASS_COORDINATOR" },
    { editionId: edition.id, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
    { editionId: edition.id, volunteerId: finance.volunteerId, role: "FINANCE" },
    { editionId: edition.id, volunteerId: purchasing.volunteerId, role: "PURCHASING" },
    { editionId: edition.id, volunteerId: reporter.volunteerId, role: "RECREATION" },
  ] });
  await concederAcessoDePapel(ctx.db, edition.id, delegate.volunteerId, "CLASS_COORDINATOR");
  await concederAcessoDePapel(ctx.db, edition.id, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await concederAcessoDePapel(ctx.db, edition.id, finance.volunteerId, "FINANCE");
  await concederAcessoDePapel(ctx.db, edition.id, purchasing.volunteerId, "PURCHASING");
  await concederAcessoDePapel(ctx.db, edition.id, reporter.volunteerId, "RECREATION");
  await salvarConcessoes(ctx.db, edition.id, delegate.volunteerId, [
    concessao("editions:read"), concessao("editions:create"), concessao("editions:edit"),
    concessao("accounts:reset"), concessao("people:write"), concessao("access:manage"),
    concessao("children:read", "classrooms", [six.id]),
    concessao("children:edit", "classrooms", [six.id]),
    concessao("children:registry"),
    concessao("presentations:read", "classrooms", [six.id]),
  ]);
  await gravarConcessoesDoPapel(ctx.db, edition.id, kitchen.volunteerId, "KITCHEN");
  await salvarConcessoes(ctx.db, edition.id, finance.volunteerId, [concessao("tasks:read", "own")]);
  await salvarConcessoes(ctx.db, edition.id, purchasing.volunteerId, [concessao("purchases:read")]);
  await salvarConcessoes(ctx.db, edition.id, reporter.volunteerId, [
    concessao("tasks:export"),
    concessao("occurrences:read", "classrooms", [six.id]),
  ]);
  ctx.delegate = await login(delegate.username);
  ctx.kitchen = await login(kitchen.username);
  ctx.finance = await login(finance.username);
  ctx.purchasing = await login(purchasing.username);
  ctx.reporter = await login(reporter.username);

  async function child(name: string, classroomId: string) {
    const response = await ctx.post(`editions/${edition.id}/children`, {
      fullName: `${name} ${ctx.suffix} Silva`, birthDate: "2084-01-16",
      guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: "11987654321" },
    }, ctx.coord);
    expect(response.statusCode, response.body).toBe(201);
    const childId = response.json().childId as string;
    await ctx.db.enrollment.updateMany({ where: { editionId: edition.id, childId }, data: { classroomId, status: "CONFIRMED" } });
    return childId;
  }
  ctx.childSix = await child("Crianca Seis", six.id);
  ctx.childEight = await child("Crianca Oito", eight.id);
}, 120_000);

afterAll(async () => {
  if (!enabled) return;
  await ctx.app.close();
  await ctx.db.$disconnect();
});

it("um voluntário novo fica sem módulos até a concessão ser gravada", async () => {
  const created = await ctx.post(`editions/${ctx.editionId}/volunteers`, {
    fullName: "Novo Coordenador Silva", role: "CLASS_COORDINATOR", classroomId: ctx.eightId, username: `novo-${ctx.suffix}`,
  }, ctx.coord);
  expect(created.statusCode, created.body).toBe(201);
  const volunteerId = created.json().volunteerId as string;
  expect(created.json()).not.toHaveProperty("temporaryPassword");
  expect(await ctx.db.editionAssignment.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.participation.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.editionAccess.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.user.count({ where: { volunteerId } })).toBe(0);
  expect(await ctx.db.editionPermission.count({ where: { volunteerId } })).toBe(0);

  const username = `novo-${ctx.suffix}`;
  const senhaInicial = `senha-inicial-${ctx.suffix}-ok`;
  const senhaNova = `senha-nova-${ctx.suffix}-ok`;
  await ctx.db.user.create({ data: { username, volunteerId, passwordHash: await hashPassword(senhaInicial), mustChangePassword: true } });
  await ctx.db.editionAccess.create({ data: { editionId: ctx.editionId, volunteerId, kind: "OPERATIONAL", active: true } });
  const first = await ctx.post("auth/login", { username, password: senhaInicial }, "");
  expect(first.statusCode).toBe(204);
  const cookie = String(first.headers["set-cookie"]).split(";")[0];
  expect((await ctx.post("auth/password", { currentPassword: senhaInicial, newPassword: senhaNova }, cookie)).statusCode).toBe(204);
  const session = String((await ctx.post("auth/login", { username, password: senhaNova }, "")).headers["set-cookie"]).split(";")[0];
  expect((await ctx.get(`editions/${ctx.editionId}/classrooms`, session)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionId}/calls?date=2091-06-16`, session)).statusCode).toBe(403);

  await salvarConcessoes(ctx.db, ctx.editionId, volunteerId, [concessao("children:read", "classrooms", [ctx.eightId])]);
  expect((await ctx.get(`editions/${ctx.editionId}/children/${ctx.childEight}`, session)).statusCode).toBe(200);
  expect((await ctx.get(`editions/${ctx.editionId}/children/${ctx.childSix}`, session)).statusCode).toBe(404);
  expect((await ctx.get(`editions/${ctx.editionId}/calls?date=2091-06-16`, session)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.otherEditionId}/children/${ctx.childEight}`, session)).statusCode).toBe(403);
  const gravadas = await ctx.db.editionPermission.findMany({ where: { volunteerId }, select: { permission: true } });
  expect(gravadas.map((row) => row.permission)).toEqual(["children:read"]);
});

it("delegado não atravessa edição, turma, equipe nem a coordenação geral", async () => {
  const edicoes = await ctx.get("editions", ctx.delegate);
  expect(edicoes.statusCode).toBe(200);
  expect(edicoes.json().map((item: { id: string }) => item.id)).toContain(ctx.editionId);
  expect(edicoes.json().map((item: { id: string }) => item.id)).not.toContain(ctx.otherEditionId);
  expect((await ctx.get(`editions/${ctx.otherEditionId}/classrooms`, ctx.delegate)).statusCode).toBe(403);

  const criada = await ctx.post("editions", { year: 2093, name: `Criada ${ctx.suffix}` }, ctx.delegate);
  expect(criada.statusCode, criada.body).toBe(201);
  const novaId = criada.json().id as string;
  const copiadas = await ctx.db.editionPermission.findMany({ where: { editionId: novaId, volunteerId: ctx.delegateVolunteerId }, select: { permission: true } });
  expect(copiadas).toEqual([]);
  expect(await ctx.db.editionAssignment.count({ where: { editionId: novaId } })).toBe(0);
  expect(await ctx.db.participation.count({ where: { editionId: novaId } })).toBe(0);
  const acessoCoord = await ctx.db.editionAccess.findUnique({
    where: { editionId_volunteerId: { editionId: novaId, volunteerId: (await ctx.db.user.findUniqueOrThrow({ where: { id: ctx.coordUserId }, select: { volunteerId: true } })).volunteerId } },
  });
  expect(acessoCoord).toMatchObject({ kind: "COORDINATION", active: true });
  expect((await ctx.get(`editions/${novaId}`, ctx.coord)).statusCode).toBe(200);
  expect((await ctx.get("editions", ctx.delegate)).json().map((item: { id: string }) => item.id)).not.toContain(novaId);

  const reset = await ctx.post(`accounts/${ctx.coordUserId}/reset`, {}, ctx.delegate);
  expect(reset.statusCode).toBe(403);
  expect(reset.json().message).toMatch(/coordenação geral/);
  const desativar = await ctx.post(`accounts/${ctx.coordUserId}/active`, { active: false }, ctx.delegate);
  expect(desativar.statusCode).toBe(403);
  const outra = await ctx.post(`editions/${ctx.editionId}/volunteers`, {
    fullName: "Outra Coordenação Silva", role: "COORDINATION", username: `coord2-${ctx.suffix}`,
  }, ctx.delegate);
  expect(outra.statusCode, outra.body).toBe(201);
  const outraId = outra.json().volunteerId as string;
  expect(await ctx.db.user.count({ where: { volunteerId: outraId } })).toBe(0);
  expect(await ctx.db.editionAccess.count({ where: { volunteerId: outraId } })).toBe(0);
  expect(await ctx.db.editionAssignment.count({ where: { volunteerId: outraId } })).toBe(0);

  expect((await ctx.put(`editions/${ctx.editionId}/children/${ctx.childEight}/care`, {
    neuro: { neuroatypical: true, condition: "fora", notes: null },
  }, ctx.delegate)).statusCode).toBe(404);
  expect((await ctx.put(`editions/${ctx.editionId}/children/${ctx.childSix}/care`, {
    address: { street: `Rua ${ctx.suffix}`, neighborhood: "Centro", number: "1" },
  }, ctx.delegate)).statusCode).toBe(204);

  expect((await ctx.post(`editions/${ctx.editionId}/presentation-assignments`, {
    date: "2091-06-16", kind: "MUSIC", classroomId: ctx.sixId,
  }, ctx.coord)).statusCode).toBe(201);
  expect((await ctx.post(`editions/${ctx.editionId}/presentation-assignments`, {
    date: "2091-06-16", kind: "THEATER", classroomId: ctx.eightId,
  }, ctx.coord)).statusCode).toBe(201);
  expect((await ctx.post(`editions/${ctx.editionId}/presentation-assignments`, {
    date: "2091-06-16", kind: "PRAYER", prayerMoment: "OPENING", freeResponsible: "Maria Souza",
  }, ctx.coord)).statusCode).toBe(201);
  const recorte = await ctx.get(`editions/${ctx.editionId}/presentation-assignments`, ctx.delegate);
  expect(recorte.json().assignments.map((item: { classroomId: string | null }) => item.classroomId)).toEqual([ctx.sixId]);
  const quadro = await ctx.get(`editions/${ctx.editionId}/presentation-assignments`, ctx.kitchen);
  expect(quadro.statusCode).toBe(200);
  expect(quadro.json().assignments.map((item: { classroomId: string | null }) => item.classroomId).sort()).toEqual([ctx.eightId, ctx.sixId, null].sort());
  expect(quadro.json().assignments.some((item: { freeResponsible: string | null }) => item.freeResponsible === "Maria Souza")).toBe(true);

  const monitor = await ctx.db.volunteer.create({ data: { fullName: `Monitor Cozinha ${ctx.suffix}` } });
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionId, volunteerId: monitor.id, role: "MONITOR", teamId: ctx.kitchenTeamId } });
  expect((await ctx.put(`editions/${ctx.editionId}/staff`, { date: "2091-06-16", marks: [{ volunteerId: monitor.id, status: "PRESENT" }] }, ctx.kitchen)).statusCode).toBe(204);
  expect((await ctx.put(`editions/${ctx.editionId}/staff`, { date: "2091-06-16", marks: [{ volunteerId: ctx.candidateVolunteerId, status: "PRESENT" }] }, ctx.kitchen)).statusCode).toBe(403);
});

it("cargo sem a permissão não revela compra nem ocorrência de outra turma", async () => {
  expect((await ctx.post(`editions/${ctx.editionId}/purchases`, {
    description: "Compra de frutas", amount: "40.00", occurredOn: "2026-12-17",
  }, ctx.coord)).statusCode).toBe(201);
  expect((await ctx.post(`editions/${ctx.editionId}/purchases`, {
    description: "Compra futura", amount: "1.00", occurredOn: "2026-12-18",
  }, ctx.coord)).statusCode).toBe(400);
  const financeiro = await ctx.get(`editions/${ctx.editionId}/summary`, ctx.finance);
  expect(financeiro.statusCode).toBe(200);
  expect(financeiro.json()).not.toHaveProperty("purchases");
  const compras = await ctx.get(`editions/${ctx.editionId}/summary`, ctx.purchasing);
  expect(compras.json().purchases).toBeGreaterThan(0);
  expect((await ctx.get(`editions/${ctx.editionId}/purchases`, ctx.finance)).statusCode).toBe(403);

  const seis = await ctx.db.enrollment.findFirstOrThrow({ where: { editionId: ctx.editionId, childId: ctx.childSix } });
  const oito = await ctx.db.enrollment.findFirstOrThrow({ where: { editionId: ctx.editionId, childId: ctx.childEight } });
  for (const [enrollmentId, description] of [[seis.id, `Visivel ${ctx.suffix}`], [oito.id, `Oculta ${ctx.suffix}`]] as const) {
    expect((await ctx.post(`editions/${ctx.editionId}/occurrences`, {
      enrollmentId, type: "OTHER", level: "GREEN", alertCoordination: false, description,
    }, ctx.coord)).statusCode).toBe(201);
  }
  const relatorio = await ctx.get(`editions/${ctx.editionId}/reports/operations?format=csv`, ctx.reporter);
  expect(relatorio.statusCode).toBe(200);
  expect(relatorio.body).toContain(`Crianca Seis ${ctx.suffix}`);
  expect(relatorio.body).not.toContain(`Crianca Oito ${ctx.suffix}`);
});
