import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const integration = process.env.TEST_DATABASE_URL ? test : test.skip;

integration("presentation assignments stay inside the edition and the coordination", async () => {
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const app = await createApp(db, origin, { authMax: 200 });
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
    const [edition, elsewhere] = await Promise.all([
      db.edition.create({ data: { name: `Apresentações ${suffix}`, year: 2027, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z") } }),
      db.edition.create({ data: { name: `Outra colônia ${suffix}`, year: 2027, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z") } }),
    ]);
    const [coordination, kitchen] = await Promise.all([
      db.user.create({ data: { username: `coord-apr-${suffix}`, passwordHash, volunteer: { create: { fullName: "Coordenação Geral" } } } }),
      db.user.create({ data: { username: `cozinha-apr-${suffix}`, passwordHash, volunteer: { create: { fullName: "Responsável Cozinha" } } } }),
    ]);
    const coord = await login(coordination.username);
    await db.editionAssignment.createMany({ data: [
      { editionId: edition.id, volunteerId: coordination.volunteerId, role: "COORDINATION" },
      { editionId: elsewhere.id, volunteerId: coordination.volunteerId, role: "COORDINATION" },
    ] });
    await concederAcessoDePapel(db, edition.id, coordination.volunteerId, "COORDINATION");
    await concederAcessoDePapel(db, elsewhere.id, coordination.volunteerId, "COORDINATION");
    await montarEstruturaDeTeste(db, edition.id);
    await montarEstruturaDeTeste(db, elsewhere.id);
    expect((await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-09", "2027-01-10", "2027-01-12", "2027-01-17"] })).statusCode).toBe(200);
    const room = (editionId: string, ageGroup: string) => db.classroom.findFirstOrThrow({ where: { editionId, ageGroup } });
    const six = await room(edition.id, "6");
    const ten = await room(edition.id, "10");
    const eleven = await room(edition.id, "11");
    const twelve = await room(edition.id, "12");
    const stage = await room(edition.id, "estagio");
    const foreign = await room(elsewhere.id, "6");
    const kitchenTeam = await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id } });
    await concederAcessoDePapel(db, edition.id, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
    await gravarConcessoesDoPapel(db, edition.id, kitchen.volunteerId, "KITCHEN");
    const kitchenSession = await login(kitchen.username);
    const base = `editions/${edition.id}/presentation-assignments`;

    const musica = await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: six.id });
    expect(musica.statusCode).toBe(201);
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: stage.id })).statusCode).toBe(201);
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: six.id })).statusCode).toBe(409);
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "THEATER", classroomId: eleven.id })).statusCode).toBe(201);
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: six.id, freeResponsible: "Ana Souza" })).statusCode).toBe(400);
    expect((await send("POST", base, coord, { date: "2027-01-11", kind: "MUSIC", classroomId: six.id })).statusCode).toBe(400);
    expect((await send("POST", base, coord, { date: "2027-01-12", kind: "MUSIC", classroomId: six.id })).statusCode).toBe(400);
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: foreign.id })).statusCode).toBe(400);

    expect((await send("POST", base, coord, { date: "2027-01-09", kind: "PRAYER", prayerMoment: "AFTERNOON_SNACK", classroomId: twelve.id, freeResponsible: "Ana Souza" })).statusCode).toBe(400);
    expect((await send("POST", base, coord, { date: "2027-01-09", kind: "PRAYER", prayerMoment: "AFTERNOON_SNACK" })).statusCode).toBe(400);
    const oracao = await send("POST", base, coord, { date: "2027-01-09", kind: "PRAYER", prayerMoment: "AFTERNOON_SNACK", classroomId: twelve.id });
    expect(oracao.statusCode).toBe(201);
    expect((await send("POST", base, coord, { date: "2027-01-09", kind: "PRAYER", prayerMoment: "AFTERNOON_SNACK", classroomId: ten.id })).statusCode).toBe(201);
    const livre = await send("POST", base, coord, { date: "2027-01-17", kind: "PRAYER", prayerMoment: "BREAKFAST", freeResponsible: "  Maria Souza  " });
    expect(livre.statusCode).toBe(201);
    expect((await send("POST", base, coord, { date: "2027-01-17", kind: "PRAYER", prayerMoment: "BREAKFAST", freeResponsible: "maria souza" })).statusCode).toBe(409);

    const lista = await send("GET", base, kitchenSession);
    expect(lista.statusCode).toBe(200);
    const nomes = lista.json().assignments.map((item: { classroomName: string | null; freeResponsible: string | null; kind: string }) => item.classroomName ?? item.freeResponsible);
    expect(nomes).toEqual(expect.arrayContaining(["6 anos", "Estágio", "11 anos", "12 anos", "10 anos", "Maria Souza"]));
    expect((await send("POST", base, kitchenSession, { date: "2027-01-10", kind: "MUSIC", classroomId: ten.id })).statusCode).toBe(403);
    expect((await send("PATCH", `${base}/${musica.json().id}`, kitchenSession, { date: "2027-01-10", kind: "MUSIC", classroomId: ten.id })).statusCode).toBe(403);
    expect((await send("DELETE", `${base}/${musica.json().id}`, kitchenSession)).statusCode).toBe(403);

    expect((await send("GET", `editions/${elsewhere.id}/presentation-assignments`, coord)).json().assignments).toEqual([]);
    expect((await send("DELETE", `editions/${elsewhere.id}/presentation-assignments/${musica.json().id}`, coord)).statusCode).toBe(404);
    expect(await db.presentationAssignment.count({ where: { id: musica.json().id, editionId: edition.id } })).toBe(1);

    expect((await send("PATCH", `${base}/${musica.json().id}`, coord, { date: "2027-01-10", kind: "THEATER", classroomId: eleven.id })).statusCode).toBe(400);
    expect((await send("PATCH", `${base}/${musica.json().id}`, coord, { date: "2027-01-17", kind: "MUSIC", classroomId: ten.id })).statusCode).toBe(204);
    expect((await send("PATCH", `${base}/${livre.json().id}`, coord, { date: "2027-01-17", kind: "PRAYER", prayerMoment: "LUNCH", classroomId: stage.id })).statusCode).toBe(204);
    const atualizada = await send("GET", base, coord);
    expect(atualizada.json().assignments.find((item: { id: string }) => item.id === livre.json().id)).toMatchObject({
      prayerMoment: "LUNCH", classroomId: stage.id, classroomName: "Estágio", freeResponsible: null,
    });

    expect((await send("DELETE", `${base}/${oracao.json().id}`, coord)).statusCode).toBe(204);
    expect((await send("GET", base, coord)).json().assignments.map((item: { id: string }) => item.id)).not.toContain(oracao.json().id);

    await db.edition.update({ where: { id: edition.id }, data: { status: "CLOSED" } });
    expect((await send("POST", base, coord, { date: "2027-01-10", kind: "MUSIC", classroomId: six.id })).statusCode).toBe(409);
    expect((await send("GET", base, coord)).statusCode).toBe(200);
    expect((await send("GET", base, kitchenSession)).statusCode).toBe(403);
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
