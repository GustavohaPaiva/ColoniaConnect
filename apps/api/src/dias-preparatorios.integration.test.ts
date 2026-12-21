import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const integration = process.env.TEST_DATABASE_URL ? test : test.skip;

integration("preparatory weekdays keep the schedule and block operational records", async () => {
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const app = await createApp(db, origin, { authMax: 200, now: () => new Date("2027-01-16T15:00:00.000Z") });
  const suffix = randomUUID().slice(0, 8);
  const password = `senha-local-${suffix}-ok`;
  const passwordHash = await hashPassword(password);
  const send = (method: string, path: string, cookie: string, payload?: object) => app.inject({
    method, url: `/api/v1/${path}`,
    headers: { origin, cookie, ...(payload ? { "content-type": "application/json" } : {}) },
    payload,
  });
  async function login(username: string) {
    const response = await send("POST", "auth/login", "", { username, password });
    expect(response.statusCode).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0];
  }

  try {
    const edition = await db.edition.create({
      data: { name: `Preparação ${suffix}`, year: 2027, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z") },
    });
    const coordination = await db.user.create({ data: { username: `coord-prep-${suffix}`, passwordHash, volunteer: { create: { fullName: "Coordenação Geral" } } } });
    const coord = await login(coordination.username);
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(db, edition.id, coordination.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(db, edition.id);
    expect((await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-12", "2027-01-16", "2027-01-17"] })).statusCode).toBe(200);

    const six = await db.classroom.findFirstOrThrow({ where: { editionId: edition.id, ageGroup: "6" } });
    const child = await db.child.create({ data: { fullName: `Lia Preparação ${suffix}`, birthDate: new Date("2021-01-16T00:00:00.000Z") } });
    const enrollment = await db.enrollment.create({ data: { editionId: edition.id, childId: child.id, classroomId: six.id, status: "CONFIRMED" } });

    for (const date of ["2027-01-12", "2027-01-16", "2027-01-17"]) {
      const atividade = await send("POST", `editions/${edition.id}/activities`, coord, {
        title: `Atividade ${date}`, date, startTime: "09:00", endTime: "10:00", wholeEdition: true,
      });
      expect(atividade.statusCode, atividade.body).toBe(201);
      const lista = await send("GET", `editions/${edition.id}/activities?date=${date}`, coord);
      expect(lista.statusCode).toBe(200);
      expect(lista.json().activities.map((item: { title: string }) => item.title)).toContain(`Atividade ${date}`);
    }

    const terca = "2027-01-12";
    expect((await send("PUT", `editions/${edition.id}/calls/${six.id}`, coord, { date: terca, marks: [{ enrollmentId: enrollment.id, status: "PRESENT" }] })).statusCode).toBe(400);
    expect((await send("PUT", `editions/${edition.id}/staff`, coord, { date: terca, marks: [{ volunteerId: coordination.volunteerId, status: "PRESENT" }] })).statusCode).toBe(400);
    expect((await send("PUT", `editions/${edition.id}/visitors`, coord, { date: terca, count: 2 })).statusCode).toBe(400);
    expect((await send("POST", `editions/${edition.id}/classrooms/${six.id}/diary`, coord, { date: terca, kind: "ACTIVITY", title: "Terça", body: "Dia de preparação." })).statusCode).toBe(400);
    expect((await send("PUT", `editions/${edition.id}/menu`, coord, { date: terca, breakfast: "Pão", lunch: "Arroz", afternoonSnack: "Fruta" })).statusCode).toBe(400);
    expect((await send("GET", `editions/${edition.id}/kitchen?date=${terca}`, coord)).statusCode).toBe(400);
    expect((await send("POST", `editions/${edition.id}/presentation-assignments`, coord, { date: terca, kind: "MUSIC", classroomId: six.id })).statusCode).toBe(400);
    expect((await send("GET", `editions/${edition.id}/reports/attendance?format=csv&date=${terca}`, coord)).statusCode).toBe(400);
    expect((await send("GET", `editions/${edition.id}/reports/kitchen?format=csv&date=${terca}`, coord)).statusCode).toBe(400);
    expect((await send("GET", `editions/${edition.id}/reports/operations?format=csv&date=${terca}`, coord)).statusCode).toBe(400);

    expect((await send("POST", `editions/${edition.id}/ledger`, coord, {
      direction: "OUT", amount: "15.00", description: "Material da preparação", occurredOn: terca, category: "material",
    })).statusCode).toBe(201);

    for (const date of ["2027-01-16", "2027-01-17"]) {
      expect((await send("PUT", `editions/${edition.id}/calls/${six.id}`, coord, { date, marks: [{ enrollmentId: enrollment.id, status: "PRESENT" }] })).statusCode).toBe(204);
      expect((await send("PUT", `editions/${edition.id}/visitors`, coord, { date, count: 1 })).statusCode).toBe(204);
      expect((await send("POST", `editions/${edition.id}/classrooms/${six.id}/diary`, coord, { date, kind: "ACTIVITY", title: `Diário ${date}`, body: "Registro do fim de semana." })).statusCode).toBe(201);
      expect((await send("PUT", `editions/${edition.id}/menu`, coord, { date, breakfast: "Pão", lunch: "Arroz", afternoonSnack: "Fruta" })).statusCode).toBe(204);
      expect((await send("GET", `editions/${edition.id}/kitchen?date=${date}`, coord)).statusCode).toBe(200);
      expect((await send("POST", `editions/${edition.id}/presentation-assignments`, coord, { date, kind: "MUSIC", classroomId: six.id })).statusCode).toBe(201);
      const presenca = await send("GET", `editions/${edition.id}/reports/attendance?format=csv&date=${date}`, coord);
      expect(presenca.statusCode).toBe(200);
      expect(presenca.body).toContain(date);
      expect(presenca.body).toContain("Presente");
      expect(presenca.body).not.toContain("2027-01-12");
    }

    const relatorioPadrao = await send("GET", `editions/${edition.id}/reports/attendance?format=csv`, coord);
    expect(relatorioPadrao.statusCode).toBe(200);
    expect(relatorioPadrao.body).toContain("2027-01-16");
    expect(relatorioPadrao.body).not.toContain("2027-01-12");

    await db.attendance.create({
      data: { enrollmentId: enrollment.id, date: new Date(`${terca}T00:00:00.000Z`), status: "PRESENT", markedById: coordination.id, markedAt: new Date() },
    });
    const historico = await send("GET", `editions/${edition.id}/calls?date=${terca}`, coord);
    expect(historico.statusCode).toBe(200);
    const chamadaTurma = historico.json().calls.find((item: { id: string }) => item.id === six.id);
    expect(chamadaTurma.children).toEqual(expect.arrayContaining([expect.objectContaining({ name: `Lia Preparação ${suffix}`, status: "PRESENT" })]));
    expect(await db.attendance.count({ where: { enrollmentId: enrollment.id, date: new Date(`${terca}T00:00:00.000Z`) } })).toBe(1);
    expect((await send("PUT", `editions/${edition.id}/calls/${six.id}`, coord, { date: terca, marks: [{ enrollmentId: enrollment.id, status: "ABSENT" }] })).statusCode).toBe(400);
    expect(await db.attendance.findUnique({ where: { enrollmentId_date: { enrollmentId: enrollment.id, date: new Date(`${terca}T00:00:00.000Z`) } } })).toMatchObject({ status: "PRESENT" });
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
