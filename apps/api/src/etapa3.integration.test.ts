import { afterAll, beforeAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PermissionGrant, PermissionId } from "@colonia/shared";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel, salvarConcessoes } from "./concessoes.js";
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
  editionA: string;
  editionB: string;
  sixA: string;
  eightA: string;
  coord: string;
  coordVolunteerId: string;
  leadSix: string;
  kitchen: string;
  reader: string;
  isolated: string;
  post: (path: string, payload: object, cookie: string) => Promise<any>;
  get: (path: string, cookie: string) => Promise<any>;
  del: (path: string, cookie: string) => Promise<any>;
};

const ctx = {} as Context;

function concessao(permission: PermissionId, scope: "own" | "classrooms" | "all" = "all", classroomIds: string[] = []): PermissionGrant {
  return { permission, scope, classroomIds, teamIds: [] };
}

beforeAll(async () => {
  if (!enabled) return;
  const databaseUrl = process.env.TEST_DATABASE_URL ?? "";
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" && target.hostname !== "localhost") {
    throw new Error("TEST_DATABASE_URL precisa apontar para o banco local descartável.");
  }
  ctx.db = connectDatabase(databaseUrl);
  ctx.app = await createApp(ctx.db, origin, { authMax: 200 });
  ctx.suffix = randomUUID().slice(0, 8);
  const passwordHash = await hashPassword(`senha-local-${ctx.suffix}-ok`);
  ctx.post = (path, payload, cookie) => ctx.app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.get = (path, cookie) => ctx.app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  ctx.del = (path, cookie) => ctx.app.inject({ method: "DELETE", url: `/api/v1/${path}`, headers: { origin, cookie } });
  async function login(username: string) {
    const response = await ctx.post("auth/login", { username, password: `senha-local-${ctx.suffix}-ok` }, "");
    expect(response.statusCode, response.body).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0] ?? "";
  }
  async function user(username: string, fullName: string) {
    return ctx.db.user.create({ data: { username: `${username}-${ctx.suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }
  const [editionA, editionB] = await Promise.all([0, 1].map((index) => ctx.db.edition.create({
    data: {
      name: `Etapa3 ${ctx.suffix} ${index}`, year: 2410 + index, status: "ACTIVE",
      startDate: new Date("2027-01-16T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-16T00:00:00.000Z"),
    },
  })));
  ctx.editionA = editionA.id;
  ctx.editionB = editionB.id;
  const [coordination, roomSix, kitchen, reader, isolated] = await Promise.all([
    user("coord3", "Coordenação Etapa Tres"),
    user("sala3", "Coordenador Seis Tres"),
    user("coz3", "Cozinha Etapa Tres"),
    user("leia3", "Leitor Ficha Tres"),
    user("isol3", "Coordenação Isolada Tres"),
  ]);
  ctx.coordVolunteerId = coordination.volunteerId;
  for (const editionId of [ctx.editionA, ctx.editionB]) {
    await ctx.db.editionAssignment.create({ data: { editionId, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(ctx.db, editionId, coordination.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(ctx.db, editionId);
  }
  await ctx.db.editionAssignment.create({ data: { editionId: ctx.editionA, volunteerId: isolated.volunteerId, role: "COORDINATION" } });
  await concederAcessoDePapel(ctx.db, ctx.editionA, isolated.volunteerId, "COORDINATION");
  const six = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: ctx.editionA, ageGroup: "6" } });
  const seven = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: ctx.editionA, ageGroup: "7" } });
  const eight = await ctx.db.classroom.findFirstOrThrow({ where: { editionId: ctx.editionA, ageGroup: "8" } });
  ctx.sixA = six.id;
  ctx.eightA = eight.id;
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: ctx.editionA, name: "Cozinha" } });
  await ctx.db.editionAssignment.createMany({ data: [
    { editionId: ctx.editionA, volunteerId: roomSix.volunteerId, role: "CLASS_COORDINATOR", classroomId: six.id },
    { editionId: ctx.editionA, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
    { editionId: ctx.editionA, volunteerId: reader.volunteerId, role: "CLASS_COORDINATOR", classroomId: seven.id },
  ] });
  await concederAcessoDePapel(ctx.db, ctx.editionA, roomSix.volunteerId, "CLASS_COORDINATOR", { classroomId: six.id });
  await concederAcessoDePapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await concederAcessoDePapel(ctx.db, ctx.editionA, reader.volunteerId, "CLASS_COORDINATOR", { classroomId: seven.id });
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, roomSix.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN");
  await salvarConcessoes(ctx.db, ctx.editionA, reader.volunteerId, [
    concessao("children:read", "classrooms", [six.id]),
    concessao("children:registry"),
  ]);
  ctx.coord = await login(coordination.username);
  ctx.leadSix = await login(roomSix.username);
  ctx.kitchen = await login(kitchen.username);
  ctx.reader = await login(reader.username);
  ctx.isolated = await login(isolated.username);
}, 60_000);

afterAll(async () => {
  if (!enabled) return;
  await ctx.app.close();
  await ctx.db.$disconnect();
});

async function matricular(fullName: string, birthDate: string, confirmar = false) {
  const created = await ctx.post(`editions/${ctx.editionA}/children`, {
    fullName, birthDate,
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: "11987654321" },
  }, ctx.coord);
  expect(created.statusCode, created.body).toBe(201);
  const childId = created.json().childId as string;
  if (confirmar) {
    const confirmation = await ctx.post(`editions/${ctx.editionA}/children/${childId}/confirmation`, {}, ctx.coord);
    expect(confirmation.statusCode, confirmation.body).toBe(204);
  }
  const enrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { editionId: ctx.editionA, childId } });
  return { childId, enrollmentId: enrollment.id, classroomId: enrollment.classroomId };
}

it("registra ocorrência de criança confirmada e bloqueia matrícula ainda não confirmada", async () => {
  const confirmada = await matricular(`Lia Confirmada ${ctx.suffix} Souza`, "2019-01-16", true);
  const espera = await matricular(`Caio Espera ${ctx.suffix} Souza`, "2020-01-16");
  const descricao = `Queda no patio ${ctx.suffix}`;
  const registro = await ctx.post(`editions/${ctx.editionA}/occurrences`, {
    enrollmentId: confirmada.enrollmentId, type: "ACCIDENT", level: "YELLOW", alertCoordination: false, description: descricao,
  }, ctx.coord);
  expect(registro.statusCode, registro.body).toBe(201);
  const bloqueio = await ctx.post(`editions/${ctx.editionA}/occurrences`, {
    enrollmentId: espera.enrollmentId, type: "OTHER", level: "GREEN", alertCoordination: false, description: `Nao deveria gravar ${ctx.suffix}`,
  }, ctx.coord);
  expect(bloqueio.statusCode).toBe(404);
  const ficha = await ctx.get(`editions/${ctx.editionA}/children/${confirmada.childId}`, ctx.coord);
  expect(ficha.statusCode).toBe(200);
  const historico = ficha.json().history.find((item: { edition: { id: string } }) => item.edition.id === ctx.editionA);
  expect(historico.occurrences[0]).toMatchObject({ description: descricao, author: "Coordenação Etapa Tres" });
  expect(historico.occurrences[0].createdAt).toBeTruthy();
});

it("children:read sozinha não devolve o histórico de ocorrências", async () => {
  const crianca = await matricular(`Nina Leitura ${ctx.suffix} Souza`, "2021-01-16", true);
  const descricao = `Descricao sigilosa ${ctx.suffix}`;
  expect((await ctx.post(`editions/${ctx.editionA}/occurrences`, {
    enrollmentId: crianca.enrollmentId, type: "BEHAVIOR", level: "GREEN", alertCoordination: false, description: descricao,
  }, ctx.coord)).statusCode).toBe(201);
  const semPermissao = await ctx.get(`editions/${ctx.editionA}/children/${crianca.childId}`, ctx.reader);
  expect(semPermissao.statusCode).toBe(200);
  expect(JSON.stringify(semPermissao.json())).not.toContain(descricao);
  expect(semPermissao.json().history[0].occurrences).toEqual([]);
  const comPermissao = await ctx.get(`editions/${ctx.editionA}/children/${crianca.childId}`, ctx.leadSix);
  expect(comPermissao.statusCode).toBe(200);
  expect(JSON.stringify(comPermissao.json())).toContain(descricao);
});

it("a abrangência de occurrences:read recorta o histórico da ficha", async () => {
  const outraTurma = await matricular(`Otto Oito ${ctx.suffix} Souza`, "2019-01-16", true);
  expect(outraTurma.classroomId).toBe(ctx.eightA);
  const descricao = `Ocorrencia da outra turma ${ctx.suffix}`;
  expect((await ctx.post(`editions/${ctx.editionA}/occurrences`, {
    enrollmentId: outraTurma.enrollmentId, type: "HEALTH", level: "ORANGE", alertCoordination: false, description: descricao,
  }, ctx.coord)).statusCode).toBe(201);
  await salvarConcessoes(ctx.db, ctx.editionA, (await ctx.db.user.findFirstOrThrow({ where: { username: `sala3-${ctx.suffix}` } })).volunteerId, [
    concessao("children:read", "all"),
    concessao("children:registry"),
    concessao("occurrences:read", "own"),
    concessao("occurrences:write", "own"),
  ]);
  const ficha = await ctx.get(`editions/${ctx.editionA}/children/${outraTurma.childId}`, ctx.leadSix);
  expect(ficha.statusCode).toBe(200);
  expect(JSON.stringify(ficha.json())).not.toContain(descricao);
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, (await ctx.db.user.findFirstOrThrow({ where: { username: `sala3-${ctx.suffix}` } })).volunteerId, "CLASS_COORDINATOR");
});

it("registra observações e restringe ocorrências de voluntário à coordenação geral", async () => {
  const voluntario = await ctx.db.volunteer.create({ data: { fullName: `Paulo Nota ${ctx.suffix}` } });
  const observacao = await ctx.post(`editions/${ctx.editionA}/volunteers/${voluntario.id}/observations`, {
    title: "Acompanhamento inicial", description: `Observacao interna ${ctx.suffix}`,
  }, ctx.coord);
  expect(observacao.statusCode, observacao.body).toBe(201);
  const ocorrencia = await ctx.post(`editions/${ctx.editionA}/volunteers/${voluntario.id}/occurrences`, {
    title: "Atraso na escala", description: `Ocorrencia formal ${ctx.suffix}`,
  }, ctx.coord);
  expect(ocorrencia.statusCode, ocorrencia.body).toBe(201);

  const listaObs = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/observations`, ctx.coord);
  expect(listaObs.statusCode).toBe(200);
  expect(listaObs.json().items).toEqual([expect.objectContaining({ kind: "OBSERVATION", title: "Acompanhamento inicial" })]);
  expect(listaObs.json().items.some((item: { kind: string }) => item.kind === "OCCURRENCE")).toBe(false);

  const listaOc = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/occurrences`, ctx.coord);
  expect(listaOc.json().items).toEqual([expect.objectContaining({ kind: "OCCURRENCE", title: "Atraso na escala" })]);
  expect(JSON.stringify(listaOc.json())).not.toContain(`Observacao interna ${ctx.suffix}`);

  for (const cookie of [ctx.kitchen, ctx.leadSix, ctx.reader]) {
    const leitura = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/occurrences`, cookie);
    expect(leitura.statusCode).toBe(403);
    expect(leitura.body).not.toContain(`Ocorrencia formal ${ctx.suffix}`);
    expect(leitura.body).not.toContain("Atraso na escala");
    const escrita = await ctx.post(`editions/${ctx.editionA}/volunteers/${voluntario.id}/occurrences`, {
      title: "Tentativa indevida", description: `Nao deve gravar ${ctx.suffix}`,
    }, cookie);
    expect(escrita.statusCode).toBe(403);
  }

  await salvarConcessoes(ctx.db, ctx.editionA, (await ctx.db.user.findFirstOrThrow({ where: { username: `leia3-${ctx.suffix}` } })).volunteerId, [
    concessao("volunteers:read"),
    concessao("volunteers:write"),
    concessao("children:read", "classrooms", [ctx.sixA]),
  ]);
  const observacaoDelegada = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/observations`, ctx.reader);
  expect(observacaoDelegada.statusCode).toBe(200);
  const ocorrenciaDelegada = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/occurrences`, ctx.reader);
  expect(ocorrenciaDelegada.statusCode).toBe(403);
  expect(ocorrenciaDelegada.body).not.toContain(`Ocorrencia formal ${ctx.suffix}`);

  const auditoria = await ctx.db.auditLog.findFirst({ where: { action: "volunteer.occurrence.created", targetId: ocorrencia.json().id } });
  expect(auditoria).toBeTruthy();
  expect(JSON.stringify(auditoria?.details ?? {})).not.toContain(`Ocorrencia formal ${ctx.suffix}`);
  expect(await ctx.db.volunteerNoteRevision.count({ where: { noteId: ocorrencia.json().id } })).toBe(1);
});

it("isola notas entre edições e preserva o registro contra exclusão física", async () => {
  const voluntario = await ctx.db.volunteer.create({ data: { fullName: `Rita Isolada ${ctx.suffix}` } });
  const notaB = await ctx.post(`editions/${ctx.editionB}/volunteers/${voluntario.id}/observations`, {
    title: "Nota da outra edição", description: `Texto exclusivo B ${ctx.suffix}`,
  }, ctx.coord);
  expect(notaB.statusCode, notaB.body).toBe(201);
  const listaA = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/observations`, ctx.isolated);
  expect(listaA.statusCode).toBe(200);
  expect(JSON.stringify(listaA.json())).not.toContain(`Texto exclusivo B ${ctx.suffix}`);
  const listaCoordA = await ctx.get(`editions/${ctx.editionA}/volunteers/${voluntario.id}/observations`, ctx.coord);
  expect(listaCoordA.statusCode).toBe(200);
  expect(JSON.stringify(listaCoordA.json())).not.toContain(`Texto exclusivo B ${ctx.suffix}`);
  const listaB = await ctx.get(`editions/${ctx.editionB}/volunteers/${voluntario.id}/observations`, ctx.isolated);
  expect(listaB.statusCode).toBe(403);
  expect((await ctx.get(`volunteers?editionId=${ctx.editionB}`, ctx.isolated)).statusCode).toBe(403);
  expect((await ctx.get(`volunteers?editionId=${ctx.editionA}`, ctx.isolated)).statusCode).toBe(200);
  await salvarConcessoes(ctx.db, ctx.editionA, (await ctx.db.user.findFirstOrThrow({ where: { username: `leia3-${ctx.suffix}` } })).volunteerId, [
    concessao("volunteers:read"),
    concessao("children:read", "classrooms", [ctx.sixA]),
  ]);
  expect((await ctx.get(`volunteers?editionId=${ctx.editionA}`, ctx.reader)).statusCode).toBe(200);
  expect((await ctx.get(`volunteers?editionId=${ctx.editionB}`, ctx.reader)).statusCode).toBe(403);

  await expect(ctx.db.volunteerNote.delete({ where: { id: notaB.json().id } })).rejects.toThrow();
  expect(await ctx.db.volunteerNote.count({ where: { id: notaB.json().id } })).toBe(1);
});

it("exclui voluntário sem vínculos e bloqueia cadastro com histórico", async () => {
  const livre = await ctx.post("volunteers", { fullName: `Livre Sem Vinculo ${ctx.suffix}` }, ctx.coord);
  expect(livre.statusCode).toBe(201);
  const livreId = livre.json().volunteerId as string;
  const previaLivre = await ctx.get(`volunteers/${livreId}/deletion`, ctx.coord);
  expect(previaLivre.json()).toMatchObject({ allowed: true, reasons: [] });
  expect((await ctx.del(`volunteers/${livreId}`, ctx.kitchen)).statusCode).toBe(403);
  expect((await ctx.del(`volunteers/${livreId}`, ctx.coord)).statusCode).toBe(204);
  expect(await ctx.db.volunteer.findUnique({ where: { id: livreId } })).toBeNull();
  expect(await ctx.db.auditLog.count({ where: { action: "volunteer.deleted", targetId: livreId } })).toBe(1);

  const comNota = await ctx.db.volunteer.create({ data: { fullName: `Com Historico ${ctx.suffix}` } });
  expect((await ctx.post(`editions/${ctx.editionA}/volunteers/${comNota.id}/observations`, {
    title: "Registro preservado", description: `Historico que impede exclusao ${ctx.suffix}`,
  }, ctx.coord)).statusCode).toBe(201);
  const bloqueio = await ctx.del(`volunteers/${comNota.id}`, ctx.coord);
  expect(bloqueio.statusCode).toBe(409);
  expect(bloqueio.json().message).toMatch(/observação/);
  expect(await ctx.db.volunteer.findUnique({ where: { id: comNota.id } })).toBeTruthy();
  expect(await ctx.db.volunteerNote.count({ where: { volunteerId: comNota.id } })).toBe(1);

  const propria = await ctx.del(`volunteers/${ctx.coordVolunteerId}`, ctx.coord);
  expect(propria.statusCode).toBe(409);
  expect(propria.json().message).toMatch(/próprio cadastro|coordenação geral|conta de usuário/);
});
