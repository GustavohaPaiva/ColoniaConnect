import { afterAll, beforeAll, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ChildRegistryItem, ChildRegistryPage } from "@colonia/shared";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const enabled = Boolean(process.env.TEST_DATABASE_URL);
const it = enabled ? test : test.skip;
const reference = "2027-01-16";

type Context = {
  db: PrismaClient;
  app: FastifyInstance;
  suffix: string;
  phone: string;
  editionA: string;
  editionB: string;
  editionC: string;
  coord: string;
  leadEight: string;
  leadSix: string;
  kitchen: string;
  room: (editionId: string, ageGroup: string) => Promise<{ id: string; name: string }>;
  post: (path: string, payload: object, cookie: string) => Promise<any>;
  put: (path: string, payload: object, cookie: string) => Promise<any>;
  get: (path: string, cookie: string) => Promise<any>;
  enroll: (cookie: string, editionId: string, fullName: string, birthDate: string, existingChildId?: string) => Promise<string>;
};

const ctx = {} as Context;

beforeAll(async () => {
  if (!enabled) return;
  ctx.db = connectDatabase(process.env.TEST_DATABASE_URL);
  ctx.app = await createApp(ctx.db, origin, { authMax: 200 });
  ctx.suffix = randomUUID().slice(0, 8);
  ctx.phone = `119${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const password = `senha-local-${ctx.suffix}-ok`;
  const passwordHash = await hashPassword(password);
  ctx.post = (path, payload, cookie) => ctx.app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.put = (path, payload, cookie) => ctx.app.inject({ method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
  ctx.get = (path, cookie) => ctx.app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  async function login(username: string) {
    const response = await ctx.post("auth/login", { username, password }, "");
    expect(response.statusCode).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0];
  }
  async function user(username: string, fullName: string) {
    return ctx.db.user.create({ data: { username: `${username}-${ctx.suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }
  const [editionA, editionB, editionC] = await Promise.all([0, 1, 2].map((index) => ctx.db.edition.create({ data: {
    name: `Crianças ${ctx.suffix} ${index}`, year: 2027, status: "ACTIVE",
    startDate: new Date(`${reference}T00:00:00.000Z`), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date(`${reference}T00:00:00.000Z`),
  } })));
  ctx.editionA = editionA.id;
  ctx.editionB = editionB.id;
  ctx.editionC = editionC.id;
  const [coordination, roomSix, roomEight, kitchen] = await Promise.all([
    user("coord", "Coordenação Geral"), user("sala6", "Coordenador Seis"), user("sala8", "Coordenador Oito"), user("cozinha", "Responsável Cozinha"),
  ]);
  ctx.coord = await login(coordination.username);
  ctx.leadSix = await login(roomSix.username);
  ctx.leadEight = await login(roomEight.username);
  ctx.kitchen = await login(kitchen.username);
  for (const editionId of [ctx.editionA, ctx.editionB, ctx.editionC]) {
    await ctx.db.editionAssignment.create({ data: { editionId, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(ctx.db, editionId, coordination.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(ctx.db, editionId);
    await ctx.db.editionOperatingDay.create({ data: { editionId, date: new Date(`${reference}T00:00:00.000Z`) } });
  }
  ctx.room = async (editionId, ageGroup) => ctx.db.classroom.findFirstOrThrow({ where: { editionId, ageGroup }, select: { id: true, name: true } });
  const eight = await ctx.room(ctx.editionA, "8");
  const six = await ctx.room(ctx.editionA, "6");
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: ctx.editionA, name: "Cozinha" } });
  await ctx.db.editionAssignment.createMany({ data: [
    { editionId: ctx.editionA, volunteerId: roomSix.volunteerId, role: "CLASS_COORDINATOR", classroomId: six.id },
    { editionId: ctx.editionA, volunteerId: roomEight.volunteerId, role: "CLASS_COORDINATOR", classroomId: eight.id },
    { editionId: ctx.editionA, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
  ] });
  await concederAcessoDePapel(ctx.db, ctx.editionA, roomSix.volunteerId, "CLASS_COORDINATOR", { classroomId: six.id });
  await concederAcessoDePapel(ctx.db, ctx.editionA, roomEight.volunteerId, "CLASS_COORDINATOR", { classroomId: eight.id });
  await concederAcessoDePapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, roomSix.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, roomEight.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, ctx.editionA, kitchen.volunteerId, "KITCHEN");
  ctx.enroll = async (cookie, editionId, fullName, birthDate, existingChildId) => {
    const response = await ctx.post(`editions/${editionId}/children`, {
      existingChildId, fullName, birthDate,
      guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
    }, cookie);
    expect(response.statusCode, response.body).toBe(201);
    return response.json().childId as string;
  };
}, 60_000);

afterAll(async () => {
  if (!enabled) return;
  await ctx.app.close();
  await ctx.db.$disconnect();
});

it("registry keeps one permanent child across editions without sensitive data or automatic confirmation", async () => {
  const anaName = `Ana  Beatriz${ctx.suffix} Costa`;
  const ana = await ctx.enroll(ctx.coord, ctx.editionA, anaName, "2019-01-16");
  const enrollmentA = await ctx.db.enrollment.findFirstOrThrow({ where: { editionId: ctx.editionA, childId: ana } });
  expect(enrollmentA.status).toBe("WAITLISTED");
  expect((await ctx.room(ctx.editionA, "8")).id).toBe(enrollmentA.classroomId);
  expect((await ctx.enroll(ctx.coord, ctx.editionB, anaName, "2019-01-16", ana))).toBe(ana);
  expect(await ctx.db.child.count({ where: { id: ana } })).toBe(1);
  expect(await ctx.db.childGuardian.count({ where: { childId: ana } })).toBe(1);
  expect(await ctx.db.guardian.count({ where: { phone: ctx.phone } })).toBe(1);
  const duplicate = await ctx.post(`editions/${ctx.editionA}/children`, {
    existingChildId: ana, fullName: anaName, birthDate: "2019-01-16",
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
  }, ctx.coord);
  expect(duplicate.statusCode).toBe(409);
  expect(await ctx.db.enrollment.count({ where: { childId: ana } })).toBe(2);

  const bruno = await ctx.enroll(ctx.coord, ctx.editionB, `Bruno Alves${ctx.suffix} Costa`, "2019-01-16");
  const cancelled = await ctx.enroll(ctx.coord, ctx.editionB, `Caio Alves${ctx.suffix} Costa`, "2021-01-16");
  const cancelledEnrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { childId: cancelled, editionId: ctx.editionB } });
  expect((await ctx.post(`editions/${ctx.editionB}/enrollments/${cancelledEnrollment.id}/offer`, {}, ctx.coord)).statusCode).toBe(204);
  expect((await ctx.post(`editions/${ctx.editionB}/enrollments/${cancelledEnrollment.id}/refuse`, {}, ctx.coord)).statusCode).toBe(204);
  const confirmedElsewhere = await ctx.db.enrollment.findFirstOrThrow({ where: { childId: ana, editionId: ctx.editionB } });
  expect((await ctx.post(`editions/${ctx.editionB}/enrollments/${confirmedElsewhere.id}/confirm`, {}, ctx.coord)).statusCode).toBe(204);
  const currentOnly = await ctx.enroll(ctx.coord, ctx.editionA, `Diana Ferreira${ctx.suffix} Gomes`, "2021-01-16");
  const currentEnrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { childId: currentOnly } });
  expect((await ctx.post(`editions/${ctx.editionA}/enrollments/${currentEnrollment.id}/confirm`, {}, ctx.coord)).statusCode).toBe(204);
  const orphan = await ctx.db.child.create({ data: { fullName: `Orfa Sem${ctx.suffix} Matricula`, birthDate: new Date("2018-01-16T00:00:00.000Z") } });
  await ctx.db.medication.create({ data: { childId: ana, name: `SEGREDO-${ctx.suffix}`, dose: "1 ml", period: "5 dias", schedule: "12h", instructions: "Conforme o responsável" } });

  const before = await ctx.db.enrollment.count({ where: { editionId: ctx.editionA } });
  const registry = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}`, ctx.coord);
  expect(registry.statusCode).toBe(200);
  expect(await ctx.db.enrollment.count({ where: { editionId: ctx.editionA } })).toBe(before);
  const page = registry.json() as ChildRegistryPage;
  const ids = page.items.map((item) => item.childId);
  expect(new Set(ids).size).toBe(ids.length);
  expect(page.total).toBe(page.items.length);
  const byId = new Map(page.items.map((item) => [item.childId, item]));
  expect(byId.get(ana)).toMatchObject({ enrollment: { status: "WAITLISTED" }, hasPriorConfirmedParticipation: true, hasPriorEnrollment: true });
  expect(byId.get(bruno)?.enrollment).toBeNull();
  expect(byId.get(bruno)).toMatchObject({ hasPriorConfirmedParticipation: false, hasPriorEnrollment: true });
  expect(byId.get(cancelled)).toMatchObject({ enrollment: null, hasPriorConfirmedParticipation: false, hasPriorEnrollment: true });
  expect(byId.get(currentOnly)).toMatchObject({ enrollment: { status: "CONFIRMED" }, hasPriorConfirmedParticipation: false, hasPriorEnrollment: false });
  expect(byId.get(orphan.id)).toMatchObject({ enrollment: null, firstRegisteredAt: null, hasPriorEnrollment: false });
  const serialized = JSON.stringify(page);
  for (const secret of [`SEGREDO-${ctx.suffix}`, ctx.phone, "Helena Responsavel", "medications", "guardians", "description"]) {
    expect(serialized).not.toContain(secret);
  }

  const spaced = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${encodeURIComponent(`ana beatriz${ctx.suffix}`)}`, ctx.coord);
  expect(spaced.json().items.map((item: ChildRegistryItem) => item.childId)).toEqual([ana]);
  const upper = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${encodeURIComponent(`BEATRIZ${ctx.suffix}`)}`, ctx.coord);
  expect(upper.json().items).toHaveLength(1);
  const combined = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&status=WAITLISTED&ageGroup=8&history=prior`, ctx.coord);
  expect(combined.json().items.map((item: ChildRegistryItem) => item.childId)).toEqual([ana]);
  const absent = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&status=NONE`, ctx.coord);
  expect(absent.json().items.map((item: ChildRegistryItem) => item.childId).sort()).toEqual([bruno, cancelled, orphan.id].sort());
  const roomEight = await ctx.room(ctx.editionA, "8");
  const byRoom = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&classroomId=${roomEight.id}`, ctx.coord);
  expect(byRoom.json().items.map((item: ChildRegistryItem) => item.childId)).toEqual([ana]);
  expect((await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&classroomId=${randomUUID()}`, ctx.coord)).statusCode).toBe(400);

  for (const sort of ["name_asc", "name_desc", "age_asc", "age_desc", "registered_asc", "registered_desc"]) {
    const complete = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&sort=${sort}&limit=50`, ctx.coord);
    const expected = (complete.json() as ChildRegistryPage).items.map((item) => item.childId);
    const walked: string[] = [];
    let cursor = "";
    for (let pageNumber = 0; pageNumber < 20 && walked.length < expected.length + 1; pageNumber += 1) {
      const response = await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&sort=${sort}&limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, ctx.coord);
      const body = response.json() as ChildRegistryPage;
      expect(body.total).toBe(expected.length);
      if (!body.items.length) break;
      walked.push(body.items[0].childId);
      cursor = body.nextCursor ?? "";
      if (!body.nextCursor) break;
    }
    expect(walked, sort).toEqual(expected);
  }
  const oldestFirst = (await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}&sort=registered_asc&limit=50`, ctx.coord)).json() as ChildRegistryPage;
  expect(oldestFirst.items.at(-1)?.childId).toBe(orphan.id);

  expect((await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}`, ctx.leadEight)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionA}/children/registry?q=${ctx.suffix}`, ctx.kitchen)).statusCode).toBe(403);
  const blocked = await ctx.post(`editions/${ctx.editionA}/children`, {
    fullName: `Bloqueada ${ctx.suffix} Turma`, birthDate: "2019-01-16",
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
  }, ctx.leadEight);
  expect(blocked.statusCode).toBe(403);

  const ownList = await ctx.get(`editions/${ctx.editionA}/children`, ctx.leadEight);
  expect(ownList.statusCode).toBe(200);
  expect(ownList.json().map((item: { childId: string }) => item.childId)).toContain(ana);
  expect(ownList.json().map((item: { childId: string }) => item.childId)).not.toContain(currentOnly);
  const occurrences = await ctx.get(`editions/${ctx.editionA}/children`, ctx.coord);
  const confirmed = occurrences.json().filter((item: { status: string }) => item.status === "CONFIRMED");
  expect(confirmed.every((item: { enrollmentId?: string; fullName?: string }) => item.enrollmentId && item.fullName)).toBe(true);
  expect((await ctx.get(`editions/${ctx.editionA}/children/${ana}`, ctx.leadEight)).statusCode).toBe(200);
  expect((await ctx.get(`editions/${ctx.editionA}/children/${currentOnly}`, ctx.leadEight)).statusCode).toBe(404);
  expect((await ctx.get(`editions/${ctx.editionA}/children/${bruno}`, ctx.coord)).statusCode).toBe(200);
  expect((await ctx.get(`editions/${ctx.editionA}/children/${bruno}`, ctx.leadEight)).statusCode).toBe(404);
  const detail = (await ctx.get(`editions/${ctx.editionA}/children/${ana}`, ctx.coord)).json();
  expect(JSON.stringify(detail.history)).toContain(ctx.editionB);
  expect(JSON.stringify(detail)).toContain(`SEGREDO-${ctx.suffix}`);

  const otherGuardian = await ctx.put(`editions/${ctx.editionA}/children/${ana}/care`, {
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
  }, ctx.coord);
  expect(otherGuardian.statusCode).toBe(204);
  expect(await ctx.db.childGuardian.count({ where: { childId: ana } })).toBe(1);
  const secondPhone = `118${ctx.phone.slice(3)}`;
  expect((await ctx.put(`editions/${ctx.editionA}/children/${ana}/care`, {
    guardian: { fullName: "Carlos Responsavel Silva", relationship: "pai", phone: secondPhone },
  }, ctx.coord)).statusCode).toBe(204);
  expect(await ctx.db.childGuardian.count({ where: { childId: ana } })).toBe(2);
});

it("age bands place 4 to 15 year olds and keep confirmation capacity intact", async () => {
  const births: Array<[string, string, string]> = [
    ["2023-01-16", "4", "4 e 5 anos"],
    ["2022-01-17", "4", "4 e 5 anos"],
    ["2022-01-16", "5", "4 e 5 anos"],
    ["2021-01-16", "6", "6 anos"],
    ["2016-01-16", "11", "11 anos"],
    ["2015-01-17", "11", "11 anos"],
    ["2015-01-16", "12", "12 anos"],
    ["2014-01-17", "12", "12 anos"],
    ["2014-01-16", "13", "Estágio"],
    ["2012-01-16", "15", "Estágio"],
  ];
  for (const [birthDate, age, classroom] of births) {
    const childId = await ctx.enroll(ctx.coord, ctx.editionA, `Idade ${age} ${birthDate} ${ctx.suffix}`, birthDate);
    const enrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { childId, editionId: ctx.editionA }, include: { classroom: true } });
    expect(enrollment.status).toBe("WAITLISTED");
    expect(enrollment.classroom?.name).toBe(classroom);
  }
  for (const [birthDate, pattern] of [["2023-01-17", /Não há turma para 3 anos/], ["2011-01-16", /Não há turma para 16 anos/]] as const) {
    const response = await ctx.post(`editions/${ctx.editionA}/children`, {
      fullName: `Fora da Faixa ${ctx.suffix}`, birthDate,
      guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
    }, ctx.coord);
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toMatch(pattern);
  }

  const ten = await ctx.room(ctx.editionA, "10");
  await ctx.db.classroom.update({ where: { id: ten.id }, data: { capacity: 1 } });
  try {
    const first = await ctx.enroll(ctx.coord, ctx.editionA, `Vaga Um ${ctx.suffix} Lima`, "2017-01-16");
    const second = await ctx.enroll(ctx.coord, ctx.editionA, `Vaga Dois ${ctx.suffix} Lima`, "2017-01-16");
    const firstEnrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { childId: first } });
    const secondEnrollment = await ctx.db.enrollment.findFirstOrThrow({ where: { childId: second } });
    expect(firstEnrollment.status).toBe("WAITLISTED");
    expect((await ctx.post(`editions/${ctx.editionA}/enrollments/${secondEnrollment.id}/offer`, {}, ctx.coord)).statusCode).toBe(409);
    expect((await ctx.post(`editions/${ctx.editionA}/enrollments/${firstEnrollment.id}/offer`, {}, ctx.coord)).statusCode).toBe(204);
    expect((await ctx.post(`editions/${ctx.editionA}/enrollments/${firstEnrollment.id}/accept`, {}, ctx.coord)).statusCode).toBe(204);
    expect((await ctx.post(`editions/${ctx.editionA}/enrollments/${secondEnrollment.id}/offer`, {}, ctx.coord)).statusCode).toBe(409);
    expect((await ctx.db.enrollment.findUniqueOrThrow({ where: { id: secondEnrollment.id } })).status).toBe("WAITLISTED");
  } finally {
    await ctx.db.classroom.update({ where: { id: ten.id }, data: { capacity: 20 } });
  }

  expect((await ctx.post(`editions/${ctx.editionC}/close`, { confirmation: "ENCERRAR" }, ctx.coord)).statusCode).toBe(200);
  const closed = await ctx.post(`editions/${ctx.editionC}/children`, {
    fullName: `Depois do Fim ${ctx.suffix}`, birthDate: "2019-01-16",
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone: ctx.phone },
  }, ctx.coord);
  expect(closed.statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionC}/children/registry?q=${ctx.suffix}`, ctx.coord)).statusCode).toBe(403);
  expect((await ctx.get(`editions/${ctx.editionA}/kitchen?date=${reference}`, ctx.kitchen)).statusCode).toBe(200);
  expect(JSON.stringify((await ctx.get(`editions/${ctx.editionA}/kitchen?date=${reference}`, ctx.kitchen)).json())).not.toContain(`SEGREDO-${ctx.suffix}`);
});

it("persists address and neuro profile, edits them, and keeps them off lists", async () => {
  const referenceDate = "2028-01-09";
  const edition = await ctx.db.edition.create({
    data: {
      name: `Perfil ${ctx.suffix}`, year: 2028, status: "ACTIVE",
      startDate: new Date(`${referenceDate}T00:00:00.000Z`), endDate: new Date("2028-01-31T00:00:00.000Z"),
      ageReferenceDate: new Date(`${referenceDate}T00:00:00.000Z`),
    },
  });
  await ctx.db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date(`${referenceDate}T00:00:00.000Z`) } });
  const staff = await ctx.db.editionAssignment.findMany({
    where: { editionId: ctx.editionA, role: { in: ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN"] } },
    select: { volunteerId: true, role: true, classroom: { select: { ageGroup: true } } },
  });
  const coordination = staff.find((item) => item.role === "COORDINATION");
  const coordinatorSix = staff.find((item) => item.role === "CLASS_COORDINATOR" && item.classroom?.ageGroup === "6");
  const coordinatorEight = staff.find((item) => item.role === "CLASS_COORDINATOR" && item.classroom?.ageGroup === "8");
  const kitchen = staff.find((item) => item.role === "KITCHEN");
  expect(coordination && coordinatorSix && coordinatorEight && kitchen).toBeTruthy();
  await ctx.db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: coordination!.volunteerId, role: "COORDINATION" } });
  await concederAcessoDePapel(ctx.db, edition.id, coordination!.volunteerId, "COORDINATION");
  await montarEstruturaDeTeste(ctx.db, edition.id);
  const seven = await ctx.room(edition.id, "7");
  const eight = await ctx.room(edition.id, "8");
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
  await ctx.db.editionAssignment.createMany({ data: [
    { editionId: edition.id, volunteerId: coordinatorEight!.volunteerId, role: "CLASS_COORDINATOR", classroomId: seven.id },
    { editionId: edition.id, volunteerId: coordinatorSix!.volunteerId, role: "CLASS_COORDINATOR", classroomId: eight.id },
    { editionId: edition.id, volunteerId: kitchen!.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
  ] });
  await concederAcessoDePapel(ctx.db, edition.id, coordinatorEight!.volunteerId, "CLASS_COORDINATOR", { classroomId: seven.id });
  await concederAcessoDePapel(ctx.db, edition.id, coordinatorSix!.volunteerId, "CLASS_COORDINATOR", { classroomId: eight.id });
  await concederAcessoDePapel(ctx.db, edition.id, kitchen!.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await gravarConcessoesDoPapel(ctx.db, edition.id, coordinatorEight!.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, edition.id, coordinatorSix!.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, edition.id, kitchen!.volunteerId, "KITCHEN");

  const phone = `117${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const secondary = `116${phone.slice(3)}`;
  const condition = `Condicao ${ctx.suffix}`;
  const notes = `Observacao ${ctx.suffix}`;
  const street = `Rua ${ctx.suffix}`;
  const created = await ctx.post(`editions/${edition.id}/children`, {
    fullName: `Perfil ${ctx.suffix} Silva`, birthDate: "2020-01-10",
    address: { street, neighborhood: "Centro", number: "42" },
    neuro: { neuroatypical: true, condition, notes },
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone, secondaryPhone: secondary },
  }, ctx.coord);
  expect(created.statusCode, created.body).toBe(201);
  const childId = created.json().childId as string;
  const stored = await ctx.db.child.findUniqueOrThrow({
    where: { id: childId },
    include: { guardians: { include: { guardian: true } }, enrollments: { include: { classroom: true } } },
  });
  expect(stored).toMatchObject({ street, neighborhood: "Centro", streetNumber: "42", neuroatypical: true, neuroCondition: condition, neuroNotes: notes });
  expect(stored.guardians[0]?.guardian).toMatchObject({ phone, secondaryPhone: secondary });
  expect(stored.enrollments[0]?.status).toBe("WAITLISTED");
  expect(stored.enrollments[0]?.classroom?.name).toBe("7 anos");

  const turnedEight = await ctx.post(`editions/${edition.id}/children`, {
    fullName: `Idade Oito ${ctx.suffix} Lima`, birthDate: "2020-01-09",
    guardian: { fullName: "Helena Responsavel Silva", relationship: "mãe", phone },
  }, ctx.coord);
  expect(turnedEight.statusCode, turnedEight.body).toBe(201);
  expect((await ctx.db.enrollment.findFirstOrThrow({
    where: { childId: turnedEight.json().childId, editionId: edition.id }, include: { classroom: true },
  })).classroom?.name).toBe("8 anos");

  const detail = await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.coord);
  expect(detail.json()).toMatchObject({
    address: { street, neighborhood: "Centro", number: "42" },
    neuroatypical: true, neuroCondition: condition, neuroNotes: notes,
  });
  expect(detail.json().guardians[0].secondaryPhone).toBe(secondary);
  expect((await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.leadEight)).json().neuroCondition).toBe(condition);
  expect((await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.leadSix)).statusCode).toBe(404);
  expect((await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.kitchen)).statusCode).toBe(403);

  for (const body of [
    JSON.stringify((await ctx.get(`editions/${edition.id}/children`, ctx.coord)).json()),
    JSON.stringify((await ctx.get(`editions/${edition.id}/children/registry?q=${ctx.suffix}`, ctx.coord)).json()),
    JSON.stringify((await ctx.get(`editions/${edition.id}/kitchen?date=${referenceDate}`, ctx.kitchen)).json()),
  ]) {
    expect(body).not.toContain(condition);
    expect(body).not.toContain(notes);
    expect(body).not.toContain(street);
  }

  const editedStreet = `Rua Nova ${ctx.suffix}`;
  const editedNotes = `Nota nova ${ctx.suffix}`;
  expect((await ctx.put(`editions/${edition.id}/children/${childId}/care`, {
    address: { street: editedStreet, neighborhood: "Centro", number: "42" },
    neuro: { neuroatypical: true, condition, notes: editedNotes },
  }, ctx.coord)).statusCode).toBe(204);
  expect(await ctx.db.child.findUniqueOrThrow({ where: { id: childId } })).toMatchObject({
    street: editedStreet, neuroCondition: condition, neuroNotes: editedNotes,
  });
  expect((await ctx.put(`editions/${edition.id}/children/${childId}/care`, {
    neuro: { neuroatypical: false, condition: null, notes: null },
  }, ctx.coord)).statusCode).toBe(204);
  expect(await ctx.db.child.findUniqueOrThrow({ where: { id: childId } })).toMatchObject({
    street: editedStreet, neuroatypical: false, neuroCondition: null, neuroNotes: null,
  });
  expect(JSON.stringify(await ctx.db.auditLog.findMany({ where: { targetId: childId } }))).not.toContain(condition);

  const enrollmentId = stored.enrollments[0]?.id;
  expect((await ctx.post(`editions/${edition.id}/enrollments/${enrollmentId}/offer`, {}, ctx.coord)).statusCode).toBe(204);
  expect((await ctx.post(`editions/${edition.id}/enrollments/${enrollmentId}/accept`, {}, ctx.coord)).statusCode).toBe(204);
  expect((await ctx.db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } })).status).toBe("CONFIRMED");
});

it("removes the child from the system and keeps a sibling who shares the guardian", async () => {
  const period = {
    status: "ACTIVE" as const,
    startDate: new Date(`${reference}T00:00:00.000Z`),
    endDate: new Date("2027-01-31T00:00:00.000Z"),
    ageReferenceDate: new Date(`${reference}T00:00:00.000Z`),
  };
  const [edition, otherEdition] = await Promise.all([
    ctx.db.edition.create({ data: { name: `Cancelamento ${ctx.suffix}`, year: 2027, ...period } }),
    ctx.db.edition.create({ data: { name: `Outra edição ${ctx.suffix}`, year: 2028, ...period } }),
  ]);
  const staff = await ctx.db.editionAssignment.findMany({
    where: { editionId: ctx.editionA, role: { in: ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN"] } },
    select: { volunteerId: true, role: true, classroom: { select: { ageGroup: true } } },
  });
  const coordination = staff.find((item) => item.role === "COORDINATION");
  const coordinatorEight = staff.find((item) => item.role === "CLASS_COORDINATOR" && item.classroom?.ageGroup === "8");
  const kitchenStaff = staff.find((item) => item.role === "KITCHEN");
  expect(coordination && coordinatorEight && kitchenStaff).toBeTruthy();
  for (const editionId of [edition.id, otherEdition.id]) {
    await ctx.db.editionAssignment.create({ data: { editionId, volunteerId: coordination!.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(ctx.db, editionId, coordination!.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(ctx.db, editionId);
  }
  const room = await ctx.room(edition.id, "8");
  const kitchenTeam = await ctx.db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
  await ctx.db.editionAssignment.createMany({ data: [
    { editionId: edition.id, volunteerId: coordinatorEight!.volunteerId, role: "CLASS_COORDINATOR", classroomId: room.id },
    { editionId: edition.id, volunteerId: kitchenStaff!.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
  ] });
  await concederAcessoDePapel(ctx.db, edition.id, coordinatorEight!.volunteerId, "CLASS_COORDINATOR", { classroomId: room.id });
  await concederAcessoDePapel(ctx.db, edition.id, kitchenStaff!.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
  await gravarConcessoesDoPapel(ctx.db, edition.id, coordinatorEight!.volunteerId, "CLASS_COORDINATOR");
  await gravarConcessoesDoPapel(ctx.db, edition.id, kitchenStaff!.volunteerId, "KITCHEN");

  const fullName = `Lia Cancelada ${ctx.suffix} Souza`;
  const editedName = `Lia Preservada ${ctx.suffix} Souza`;
  const birthDate = "2019-01-16";
  const street = `Rua Cancelamento ${ctx.suffix}`;
  const description = `Ocorrência preservada ${ctx.suffix}`;
  const childId = await ctx.enroll(ctx.coord, edition.id, fullName, birthDate);
  const created = await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.coord);
  expect(created.statusCode).toBe(200);
  expect(created.json()).toMatchObject({ fullName, guardians: [expect.objectContaining({ fullName: "Helena Responsavel Silva" })] });
  const createdHistory = created.json().history.find((item: { edition: { id: string } }) => item.edition.id === edition.id);
  expect(createdHistory).toMatchObject({ status: "WAITLISTED", classroom: "8 anos" });
  const enrollmentId = createdHistory.enrollmentId as string;

  expect((await ctx.put(`editions/${edition.id}/children/${childId}/care`, {
    fullName: editedName,
    address: { street, neighborhood: "Centro", number: "18" },
    medications: [{ name: "Dipirona", dose: "1 comprimido", period: "se houver febre", schedule: "8h", instructions: "Avisar a coordenação" }],
  }, ctx.coord)).statusCode).toBe(204);
  expect((await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.coord)).json().fullName).toBe(editedName);

  const confirmation = await ctx.post(`editions/${edition.id}/children/${childId}/confirmation`, {}, ctx.coord);
  expect(confirmation.statusCode, confirmation.body).toBe(204);
  const confirmed = await ctx.db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId }, include: { classroom: true } });
  expect(confirmed.status).toBe("CONFIRMED");
  expect(confirmed.classroom?.name).toBe("8 anos");

  const occurrence = await ctx.post(`editions/${edition.id}/occurrences`, {
    enrollmentId, type: "BEHAVIOR", level: "GREEN", alertCoordination: false, description,
  }, ctx.coord);
  expect(occurrence.statusCode, occurrence.body).toBe(201);
  await ctx.db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date(`${reference}T00:00:00.000Z`) } });
  const marked = await ctx.app.inject({
    method: "PUT",
    url: `/api/v1/editions/${edition.id}/calls/${room.id}`,
    headers: { origin, cookie: ctx.coord, "content-type": "application/json" },
    payload: { date: reference, marks: [{ enrollmentId, status: "PRESENT" }] },
  });
  expect(marked.statusCode, marked.body).toBe(204);
  const otherChildId = await ctx.enroll(ctx.coord, otherEdition.id, editedName, birthDate, childId);
  expect(otherChildId).toBe(childId);
  const siblingName = `Davi Preservado ${ctx.suffix} Lima`;
  const siblingId = await ctx.enroll(ctx.coord, edition.id, siblingName, "2018-01-16");
  const guardianId = (await ctx.db.childGuardian.findFirstOrThrow({ where: { childId } })).guardianId;
  expect(await ctx.db.childGuardian.count({ where: { guardianId, childId: siblingId } })).toBe(1);
  const remove = (id: string, cookie: string) => ctx.app.inject({
    method: "DELETE",
    url: `/api/v1/editions/${edition.id}/children/${id}`,
    headers: { origin, cookie },
  });

  for (const cookie of [ctx.leadEight, ctx.kitchen, ""]) {
    const denied = await remove(childId, cookie);
    expect([401, 403]).toContain(denied.statusCode);
  }
  expect((await remove(randomUUID(), ctx.coord)).statusCode).toBe(404);
  expect((await ctx.db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } })).status).toBe("CONFIRMED");

  expect((await remove(childId, ctx.coord)).statusCode).toBe(204);
  expect((await remove(childId, ctx.coord)).statusCode).toBe(404);

  expect(await ctx.db.child.findUnique({ where: { id: childId } })).toBeNull();
  expect(await ctx.db.enrollment.count({ where: { childId } })).toBe(0);
  expect(await ctx.db.occurrence.count({ where: { description } })).toBe(0);
  expect(await ctx.db.attendance.count({ where: { enrollmentId } })).toBe(0);
  expect(await ctx.db.attendanceChange.count({ where: { enrollmentId } })).toBe(0);
  expect(await ctx.db.medication.count({ where: { childId } })).toBe(0);
  expect(await ctx.db.child.findUnique({ where: { id: siblingId } })).toMatchObject({ fullName: siblingName });
  expect(await ctx.db.guardian.findUnique({ where: { id: guardianId } })).toBeTruthy();
  expect(await ctx.db.enrollment.count({ where: { childId: siblingId, editionId: edition.id } })).toBe(1);
  expect(await ctx.db.auditLog.count({ where: { targetId: childId, action: "child.deleted" } })).toBe(1);

  expect((await ctx.get(`editions/${edition.id}/children/${childId}`, ctx.coord)).statusCode).toBe(404);
  expect((await ctx.get(`editions/${otherEdition.id}/children/${childId}`, ctx.coord)).statusCode).toBe(404);
  const calls = await ctx.get(`editions/${edition.id}/calls?date=${reference}`, ctx.coord);
  expect(calls.statusCode).toBe(200);
  expect(calls.json().calls.flatMap((call: { children: Array<{ enrollmentId: string; name: string }> }) => call.children).some((item: { name: string }) => item.name === editedName)).toBe(false);
  const kitchen = await ctx.get(`editions/${edition.id}/kitchen?date=${reference}`, ctx.kitchen);
  expect(kitchen.statusCode).toBe(200);
  expect(JSON.stringify(kitchen.json())).not.toContain(editedName);
  const classroom = await ctx.get(`editions/${edition.id}/classrooms/${room.id}`, ctx.coord);
  expect(classroom.json().children.some((item: { childId: string }) => item.childId === childId)).toBe(false);
  expect(classroom.json().confirmed).toBe(0);
  const registry = await ctx.get(`editions/${edition.id}/children/registry?q=${encodeURIComponent(editedName)}`, ctx.coord);
  expect(registry.json().items.some((item: { childId: string }) => item.childId === childId)).toBe(false);
  const siblings = await ctx.get(`editions/${edition.id}/children/registry?q=${encodeURIComponent(siblingName)}`, ctx.coord);
  expect(siblings.json().items.some((item: { childId: string }) => item.childId === siblingId)).toBe(true);
});
