import { afterAll, beforeAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PermissionGrant } from "@colonia/shared";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { salvarConcessoes } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const enabled = Boolean(process.env.TEST_DATABASE_URL);
const it = enabled ? test : test.skip;

function concessao(
  permission: PermissionGrant["permission"],
  scope: PermissionGrant["scope"] = "all",
  classroomIds: string[] = [],
  teamIds: string[] = [],
): PermissionGrant {
  return { permission, scope, classroomIds, teamIds };
}

type Context = {
  db: PrismaClient;
  app: FastifyInstance;
  suffix: string;
  editionId: string;
  otherEditionId: string;
  dezId: string;
  seisId: string;
  recreacaoId: string;
  day: string;
  coord: string;
  marina: string;
  marinaId: string;
  foraId: string;
  cozinha: string;
  semParticipacao: string;
  semAcesso: string;
  revogado: string;
  outro: string;
  post: (path: string, payload: object, cookie: string) => Promise<any>;
  put: (path: string, payload: object, cookie: string) => Promise<any>;
  get: (path: string, cookie: string) => Promise<any>;
};

const ctx = {} as Context;

beforeAll(async () => {
  if (!enabled) return;
  const databaseUrl = process.env.TEST_DATABASE_URL ?? "";
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" && target.hostname !== "localhost") {
    throw new Error("TEST_DATABASE_URL precisa apontar para o banco local descartável.");
  }
  ctx.db = connectDatabase(databaseUrl);
  ctx.app = await createApp(ctx.db, origin, { authMax: 400 });
  ctx.suffix = randomUUID().slice(0, 8);
  ctx.day = "2098-01-11";
  const passwordHash = await hashPassword(`senha-local-${ctx.suffix}-ok`);
  ctx.post = (path, payload, cookie) => ctx.app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.put = (path, payload, cookie) => ctx.app.inject({ method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.get = (path, cookie) => ctx.app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  async function login(username: string) {
    const response = await ctx.post("auth/login", { username, password: `senha-local-${ctx.suffix}-ok` }, "");
    expect(response.statusCode, response.body).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0] ?? "";
  }
  async function user(username: string, fullName: string) {
    return ctx.db.user.create({ data: { username: `${username}-${ctx.suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }
  const edition = await ctx.db.edition.create({ data: {
    name: `Atuação ${ctx.suffix}`, year: 2098, status: "ACTIVE",
    startDate: new Date("2098-01-06T00:00:00.000Z"), endDate: new Date("2098-01-20T00:00:00.000Z"), ageReferenceDate: new Date("2098-01-09T00:00:00.000Z"),
  } });
  const other = await ctx.db.edition.create({ data: {
    name: `Outra atuação ${ctx.suffix}`, year: 2099, status: "ACTIVE",
    startDate: new Date("2099-01-06T00:00:00.000Z"), endDate: new Date("2099-01-20T00:00:00.000Z"), ageReferenceDate: new Date("2099-01-09T00:00:00.000Z"),
  } });
  ctx.editionId = edition.id;
  ctx.otherEditionId = other.id;
  await ctx.db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date(`${ctx.day}T00:00:00.000Z`) } });
  await ctx.db.editionOperatingDay.create({ data: { editionId: other.id, date: new Date("2099-01-11T00:00:00.000Z") } });
  await montarEstruturaDeTeste(ctx.db, edition.id);
  await montarEstruturaDeTeste(ctx.db, other.id);
  const dez = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: edition.id, ageGroup: "10" } });
  const seis = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: edition.id, ageGroup: "6" } });
  const recreacao = await ctx.db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Recreação" } });
  ctx.dezId = dez.id;
  ctx.seisId = seis.id;
  ctx.recreacaoId = recreacao.id;

  const [coordination, marina, fora, cozinha, semParticipacao, semAcesso, revogado, outro] = await Promise.all([
    user("coord-atua", "Coordenação da Atuação"),
    user("marina-atua", "Marina da Recreação"),
    user("fora-atua", "Pessoa da Turma Seis"),
    user("cozinha-atua", "Cozinha sem Cargo"),
    user("sem-part-atua", "Conta sem Participação"),
    user("sem-acesso-atua", "Conta sem Acesso"),
    user("revogado-atua", "Acesso Revogado"),
    user("outro-atua", "Permissões de Outra Edição"),
  ]);
  ctx.marinaId = marina.volunteerId;
  ctx.foraId = fora.volunteerId;
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: coordination.volunteerId, kind: "COORDINATION", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: marina.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: cozinha.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: semParticipacao.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: revogado.volunteerId, kind: "OPERATIONAL", active: false, revokedAt: new Date() } });
  await ctx.db.editionAccess.create({ data: { editionId: other.id, volunteerId: revogado.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: edition.id, volunteerId: outro.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.editionAccess.create({ data: { editionId: other.id, volunteerId: outro.volunteerId, kind: "OPERATIONAL", active: true } });
  await ctx.db.participation.create({ data: { editionId: edition.id, volunteerId: marina.volunteerId, participationFunction: "COORDINATOR", teamId: recreacao.id } });
  await ctx.db.participation.create({ data: { editionId: edition.id, volunteerId: marina.volunteerId, participationFunction: "SUPPORT", classroomId: dez.id } });
  await ctx.db.participation.create({ data: { editionId: edition.id, volunteerId: fora.volunteerId, participationFunction: "VOLUNTEER", classroomId: seis.id } });
  await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: revogado.volunteerId, role: "CLASS_COORDINATOR", classroomId: dez.id, active: true } });
  await salvarConcessoes(ctx.db, edition.id, marina.volunteerId, [
    concessao("attendance:read", "all"),
    concessao("attendance:write", "classrooms", [dez.id]),
    concessao("staff:read", "own"),
    concessao("staff:write", "own"),
  ]);
  await salvarConcessoes(ctx.db, edition.id, cozinha.volunteerId, [concessao("kitchen:read")]);
  await salvarConcessoes(ctx.db, edition.id, semParticipacao.volunteerId, [
    concessao("attendance:read", "own"),
    concessao("staff:read", "own"),
  ]);
  await salvarConcessoes(ctx.db, other.id, revogado.volunteerId, [concessao("classrooms:read")]);
  await salvarConcessoes(ctx.db, edition.id, outro.volunteerId, [concessao("classrooms:read")]);
  await salvarConcessoes(ctx.db, other.id, outro.volunteerId, [concessao("kitchen:read")]);
  ctx.coord = await login(coordination.username);
  ctx.marina = await login(marina.username);
  ctx.cozinha = await login(cozinha.username);
  ctx.semParticipacao = await login(semParticipacao.username);
  ctx.semAcesso = await login(semAcesso.username);
  ctx.revogado = await login(revogado.username);
  ctx.outro = await login(outro.username);
}, 120_000);

afterAll(async () => {
  if (!enabled) return;
  await ctx.app.close();
  await ctx.db.$disconnect();
});

it("a presença registrada em um destino aparece nos outros e conta uma vez", async () => {
  const chamadas = await ctx.get(`editions/${ctx.editionId}/calls?date=${ctx.day}`, ctx.marina);
  expect(chamadas.statusCode, chamadas.body).toBe(200);
  const salas = chamadas.json().calls.map((item: { id: string }) => item.id);
  expect(salas).toContain(ctx.dezId);
  expect(salas).toContain(ctx.seisId);
  expect((await ctx.put(`editions/${ctx.editionId}/calls/${ctx.seisId}`, { date: ctx.day, marks: [] }, ctx.marina)).statusCode).toBe(403);
  expect((await ctx.put(`editions/${ctx.editionId}/calls/${ctx.dezId}`, { date: ctx.day, marks: [] }, ctx.marina)).statusCode).toBe(204);
  expect((await ctx.post(`editions/${ctx.editionId}/calls/${ctx.dezId}/close`, { date: ctx.day }, ctx.marina)).statusCode).toBe(403);

  expect((await ctx.put(`editions/${ctx.editionId}/staff`, { date: ctx.day, marks: [{ volunteerId: ctx.foraId, status: "PRESENT" }] }, ctx.marina)).statusCode).toBe(403);
  expect((await ctx.put(`editions/${ctx.editionId}/staff`, { date: ctx.day, marks: [{ volunteerId: ctx.marinaId, status: "PRESENT" }] }, ctx.marina)).statusCode).toBe(204);
  expect(await ctx.db.staffAttendance.count({ where: { editionId: ctx.editionId, volunteerId: ctx.marinaId, status: "PRESENT" } })).toBe(1);

  const equipe = await ctx.get(`editions/${ctx.editionId}/staff?date=${ctx.day}`, ctx.marina);
  const linhas = equipe.json().people.filter((pessoa: { volunteerId: string }) => pessoa.volunteerId === ctx.marinaId);
  expect(linhas.map((pessoa: { team: string | null; classroom: string | null; status: string }) => ({ team: pessoa.team, classroom: pessoa.classroom, status: pessoa.status }))).toEqual(expect.arrayContaining([
    expect.objectContaining({ team: "Recreação", status: "PRESENT" }),
    expect.objectContaining({ classroom: "10 anos", status: "PRESENT" }),
  ]));
  expect(equipe.json().present).toBe(1);

  const geral = await ctx.get(`editions/${ctx.editionId}/staff?date=${ctx.day}`, ctx.coord);
  const presentes = new Set(geral.json().people.filter((pessoa: { status: string }) => pessoa.status === "PRESENT").map((pessoa: { volunteerId: string }) => pessoa.volunteerId));
  expect(presentes.has(ctx.marinaId)).toBe(true);
  expect(geral.json().present).toBe(presentes.size);

  const cozinha = await ctx.get(`editions/${ctx.editionId}/kitchen?date=${ctx.day}`, ctx.cozinha);
  expect(cozinha.statusCode, cozinha.body).toBe(200);
  expect(cozinha.json().headcount.staffPresent).toBe(1);
  expect(JSON.stringify(cozinha.json())).not.toContain("senha-local");

  const relatorio = await ctx.get(`editions/${ctx.editionId}/reports/operations?format=csv&date=${ctx.day}`, ctx.coord);
  expect(relatorio.statusCode, relatorio.body).toBe(200);
  expect(relatorio.body).toContain("\"Pessoas na edição\";\"2\"");
  expect(relatorio.body).toContain("\"Pessoas presentes no dia\";\"1\"");
  expect((await ctx.get(`editions/${ctx.editionId}/reports/operations?format=csv&date=${ctx.day}`, ctx.marina)).statusCode).toBe(403);
  expect((await ctx.post(`editions/${ctx.editionId}/tasks`, { title: "Fora da permissão", details: "Não pode criar", targetTeamId: ctx.recreacaoId }, ctx.marina)).statusCode).toBe(403);
});

it("separa conta sem acesso, sem participação, acesso revogado e permissões por edição", async () => {
  expect((await ctx.get(`editions/${ctx.editionId}/calls?date=${ctx.day}`, ctx.semParticipacao)).json().calls).toEqual([]);
  expect((await ctx.get(`editions/${ctx.editionId}/staff?date=${ctx.day}`, ctx.semParticipacao)).json().people).toEqual([]);
  expect((await ctx.get(`editions/${ctx.editionId}/calls?date=${ctx.day}`, ctx.semAcesso)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionId}/calls?date=${ctx.day}`, ctx.revogado)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.otherEditionId}/classrooms`, ctx.revogado)).statusCode).toBe(200);

  expect((await ctx.get(`editions/${ctx.editionId}/classrooms`, ctx.outro)).statusCode).toBe(200);
  expect((await ctx.get(`editions/${ctx.otherEditionId}/classrooms`, ctx.outro)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionId}/kitchen?date=${ctx.day}`, ctx.outro)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.otherEditionId}/kitchen?date=2099-01-11`, ctx.outro)).statusCode).toBe(200);

  const acessos = await ctx.get(`editions/${ctx.editionId}/access`, ctx.coord);
  expect(acessos.statusCode, acessos.body).toBe(200);
  expect(acessos.json().summary.withoutEditionAccess).toBeGreaterThanOrEqual(1);
  const semAcesso = acessos.json().people.find((pessoa: { fullName: string }) => pessoa.fullName === "Conta sem Acesso");
  expect(semAcesso).toMatchObject({ hasAccount: true, access: null });

  const criada = await ctx.post("editions", { year: 2097, name: `Nova atuação ${ctx.suffix}` }, ctx.coord);
  expect(criada.statusCode, criada.body).toBe(201);
  const novaId = criada.json().id as string;
  const coordenacao = await ctx.db.user.findFirstOrThrow({ where: { username: `coord-atua-${ctx.suffix}` }, select: { volunteerId: true } });
  expect(await ctx.db.editionAssignment.count({ where: { editionId: novaId } })).toBe(0);
  expect(await ctx.db.participation.count({ where: { editionId: novaId } })).toBe(0);
  expect(await ctx.db.editionPermission.count({ where: { editionId: novaId, volunteerId: coordenacao.volunteerId } })).toBe(0);
  expect(await ctx.db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId: novaId, volunteerId: coordenacao.volunteerId } } })).toMatchObject({ kind: "COORDINATION", active: true });
  expect((await ctx.get(`editions/${novaId}`, ctx.coord)).statusCode).toBe(200);
});
