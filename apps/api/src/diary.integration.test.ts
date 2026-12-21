import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const integration = process.env.TEST_DATABASE_URL ? test : test.skip;

integration("the classroom diary keeps several entries, revisions and the classroom boundary", async () => {
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const app = await createApp(db, origin, { authMax: 200 });
  const suffix = randomUUID().slice(0, 8);
  const texto = `texto-unico-${suffix}`;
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
      db.edition.create({ data: { name: `Diário ${suffix}`, year: 2027, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z") } }),
      db.edition.create({ data: { name: `Outra edição ${suffix}`, year: 2027, status: "ACTIVE", startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-09T00:00:00.000Z") } }),
    ]);
    const [coordination, roomSix, roomEight, kitchen] = await Promise.all([
      db.user.create({ data: { username: `coord-dia-${suffix}`, passwordHash, volunteer: { create: { fullName: "Coordenação Geral" } } } }),
      db.user.create({ data: { username: `sala6-dia-${suffix}`, passwordHash, volunteer: { create: { fullName: "Coordenador Seis" } } } }),
      db.user.create({ data: { username: `sala8-dia-${suffix}`, passwordHash, volunteer: { create: { fullName: "Coordenador Oito" } } } }),
      db.user.create({ data: { username: `cozinha-dia-${suffix}`, passwordHash, volunteer: { create: { fullName: "Responsável Cozinha" } } } }),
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
    expect((await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-09", "2027-01-10"] })).statusCode).toBe(200);
    const room = (editionId: string, ageGroup: string) => db.classroom.findFirstOrThrow({ where: { editionId, ageGroup } });
    const six = await room(edition.id, "6");
    const eight = await room(edition.id, "8");
    const foreign = await room(elsewhere.id, "6");
    const kitchenTeam = await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
    await db.editionAssignment.createMany({ data: [
      { editionId: edition.id, volunteerId: roomSix.volunteerId, role: "CLASS_COORDINATOR", classroomId: six.id },
      { editionId: edition.id, volunteerId: roomEight.volunteerId, role: "CLASS_COORDINATOR", classroomId: eight.id },
      { editionId: edition.id, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: kitchenTeam.id },
    ] });
    await concederAcessoDePapel(db, edition.id, roomSix.volunteerId, "CLASS_COORDINATOR", { classroomId: six.id });
    await concederAcessoDePapel(db, edition.id, roomEight.volunteerId, "CLASS_COORDINATOR", { classroomId: eight.id });
    await concederAcessoDePapel(db, edition.id, kitchen.volunteerId, "KITCHEN", { teamId: kitchenTeam.id });
    await gravarConcessoesDoPapel(db, edition.id, roomSix.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, roomEight.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, kitchen.volunteerId, "KITCHEN");
    const leadSix = await login(roomSix.username);
    const leadEight = await login(roomEight.username);
    const kitchenSession = await login(kitchen.username);
    const base = (editionId: string, classroomId: string) => `editions/${editionId}/classrooms/${classroomId}/diary`;
    const relato = (title: string, body: string, kind = "ACTIVITY") => ({ date: "2027-01-09", kind, title, body });

    const primeiro = await send("POST", base(edition.id, six.id), coord, relato("Chegada", `${texto} da manhã`));
    const segundo = await send("POST", base(edition.id, six.id), coord, relato("Lanche", `${texto} da tarde`, "OBSERVATION"));
    expect(primeiro.statusCode).toBe(201);
    expect(segundo.statusCode).toBe(201);
    expect(primeiro.json().id).not.toBe(segundo.json().id);

    const lista = await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, coord);
    expect(lista.statusCode).toBe(200);
    expect(lista.json().entries).toHaveLength(2);
    expect(lista.json().entries.map((item: { title: string }) => item.title)).toEqual(["Chegada", "Lanche"]);
    expect(lista.json().entries[0]).not.toHaveProperty("body");
    expect(lista.json().entries[0]).toMatchObject({ authorName: "Coordenação Geral", kind: "ACTIVITY", date: "2027-01-09", editable: true, withdrawnAt: null });
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-10`, coord)).json().entries).toEqual([]);

    const outroDia = await send("POST", base(edition.id, six.id), leadSix, { date: "2027-01-10", kind: "HAPPENING", title: "Chuva", body: "A atividade externa foi para o salão." });
    expect(outroDia.statusCode).toBe(201);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, coord)).json().entries).toHaveLength(2);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-10`, leadSix)).json().entries.map((item: { title: string }) => item.title)).toEqual(["Chuva"]);

    expect((await send("GET", `${base(edition.id, eight.id)}?date=2027-01-09`, leadSix)).statusCode).toBe(403);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, leadEight)).statusCode).toBe(403);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, kitchenSession)).statusCode).toBe(403);
    expect((await send("POST", base(edition.id, eight.id), leadSix, relato("Fora", "Este relato não pode entrar na outra turma."))).statusCode).toBe(403);
    expect((await send("POST", base(edition.id, foreign.id), coord, relato("Cruzada", "Uma turma de outra edição não recebe este relato."))).statusCode).toBe(404);
    expect((await send("GET", `${base(elsewhere.id, six.id)}?date=2027-01-09`, leadSix)).statusCode).toBe(403);
    expect((await send("GET", `${base(elsewhere.id, foreign.id)}?date=2027-01-09`, leadSix)).statusCode).toBe(403);
    expect((await send("GET", `${base(edition.id, eight.id)}/${primeiro.json().id}`, coord)).statusCode).toBe(404);
    const detalhe = await send("GET", `${base(edition.id, six.id)}/${primeiro.json().id}`, coord);
    expect(detalhe.statusCode).toBe(200);
    expect(detalhe.json().body).toBe(`${texto} da manhã`);
    expect(detalhe.json().revisions.map((item: { action: string; body: string }) => [item.action, item.body])).toEqual([["CREATED", `${texto} da manhã`]]);

    expect((await send("PATCH", `${base(edition.id, six.id)}/${primeiro.json().id}`, leadSix, { kind: "ACTIVITY", title: "Chegada", body: "O coordenador não altera relato da coordenação." })).statusCode).toBe(403);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${primeiro.json().id}`, coord, { date: "2027-01-10", kind: "ACTIVITY", title: "Chegada revista", body: "O dia do relato não muda." })).statusCode).toBe(400);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${primeiro.json().id}`, coord, { kind: "HAPPENING", title: "Chegada revista", body: "O grupo entrou junto e a fila ficou curta." })).statusCode).toBe(204);
    const proprio = await send("POST", base(edition.id, six.id), leadSix, relato("Roda", "A turma foi até a roda e voltou junta."));
    expect(proprio.statusCode).toBe(201);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${proprio.json().id}`, leadSix, { kind: "ACTIVITY", title: "Roda-gigante", body: "A turma foi até a roda-gigante e voltou junta." })).statusCode).toBe(204);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${proprio.json().id}`, coord, { kind: "ACTIVITY", title: "Roda-gigante", body: "A coordenação completou o horário da volta." })).statusCode).toBe(204);

    const revisado = await send("GET", `${base(edition.id, six.id)}/${primeiro.json().id}`, leadSix);
    expect(revisado.json().body).toBe("O grupo entrou junto e a fila ficou curta.");
    expect(revisado.json().date).toBe("2027-01-09");
    expect(revisado.json().revisions.map((item: { action: string; body: string }) => item.body)).toEqual([
      `${texto} da manhã`,
      "O grupo entrou junto e a fila ficou curta.",
    ]);
    expect(await db.classroomDiaryRevision.count({ where: { entryId: primeiro.json().id } })).toBe(2);

    expect((await send("POST", `${base(edition.id, six.id)}/${primeiro.json().id}/withdraw`, leadSix, {})).statusCode).toBe(403);
    expect((await send("POST", `${base(edition.id, six.id)}/${proprio.json().id}/withdraw`, leadSix, {})).statusCode).toBe(204);
    expect(await db.classroomDiaryEntry.count({ where: { id: proprio.json().id } })).toBe(1);
    const retirado = await db.classroomDiaryEntry.findUniqueOrThrow({ where: { id: proprio.json().id }, include: { revisions: { orderBy: { createdAt: "asc" } } } });
    expect(retirado.withdrawnAt).toBeTruthy();
    expect(retirado.body).toBe("A coordenação completou o horário da volta.");
    expect(retirado.revisions.map((item) => item.action)).toEqual(["CREATED", "EDITED", "EDITED", "WITHDRAWN"]);
    expect(retirado.revisions[0]?.body).toBe("A turma foi até a roda e voltou junta.");
    const listaRetirada = await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, coord);
    expect(listaRetirada.json().entries.find((item: { id: string }) => item.id === proprio.json().id)).toMatchObject({ withdrawnAt: expect.any(String), editable: false, withdrawable: false, deletable: true });
    expect((await send("PATCH", `${base(edition.id, six.id)}/${proprio.json().id}`, leadSix, { kind: "ACTIVITY", title: "Roda-gigante", body: "Um relato retirado não volta a ser editado." })).statusCode).toBe(409);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${proprio.json().id}`, coord, { kind: "ACTIVITY", title: "Roda-gigante", body: "A coordenação também não reedita um relato retirado." })).statusCode).toBe(409);
    expect((await send("POST", `${base(edition.id, six.id)}/${proprio.json().id}/withdraw`, coord, {})).statusCode).toBe(409);
    expect((await send("DELETE", `${base(edition.id, six.id)}/${primeiro.json().id}`, leadSix)).statusCode).toBe(403);
    expect((await send("DELETE", `${base(edition.id, six.id)}/${proprio.json().id}`, leadSix)).statusCode).toBe(204);
    expect(await db.classroomDiaryEntry.count({ where: { id: proprio.json().id } })).toBe(0);
    expect(await db.classroomDiaryRevision.count({ where: { entryId: proprio.json().id } })).toBe(0);
    expect((await send("GET", `${base(edition.id, six.id)}/${proprio.json().id}`, coord)).statusCode).toBe(404);
    expect((await send("DELETE", `${base(edition.id, six.id)}/${proprio.json().id}`, coord)).statusCode).toBe(404);
    expect((await send("DELETE", `${base(edition.id, six.id)}/${segundo.json().id}`, coord)).statusCode).toBe(204);
    const listaSemExcluidos = await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, coord);
    expect(listaSemExcluidos.json().entries.map((item: { title: string }) => item.title)).toEqual(["Chegada revista"]);

    const remocaoComDiario = await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-09"] });
    expect(remocaoComDiario.statusCode).toBe(409);
    expect(remocaoComDiario.json().message).toMatch(/diários/);
    expect(remocaoComDiario.json().message).toMatch(/10\/01\/2027/);
    const historico = await send("GET", `${base(edition.id, six.id)}?date=2027-01-10`, coord);
    expect(historico.statusCode).toBe(200);
    expect(historico.json().entries.map((item: { title: string }) => item.title)).toEqual(["Chuva"]);
    expect((await send("PATCH", `${base(edition.id, six.id)}/${outroDia.json().id}`, coord, { kind: "HAPPENING", title: "Chuva forte", body: "A atividade externa foi para o salão coberto." })).statusCode).toBe(204);
    expect((await send("DELETE", `${base(edition.id, six.id)}/${outroDia.json().id}`, coord)).statusCode).toBe(204);
    expect((await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-09"] })).statusCode).toBe(200);
    expect((await send("POST", base(edition.id, six.id), coord, { date: "2027-01-10", kind: "ACTIVITY", title: "Fora da lista", body: "Este dia deixou de ser oficial." })).statusCode).toBe(400);
    await db.edition.update({ where: { id: edition.id }, data: { startDate: new Date("2027-01-01T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z") } });
    const segunda = await send("POST", base(edition.id, six.id), coord, { date: "2027-01-11", kind: "ACTIVITY", title: "Segunda", body: "Segunda-feira ainda não está nos dias de funcionamento." });
    expect(segunda.statusCode).toBe(400);
    expect(segunda.json().message).toMatch(/dias de funcionamento/);
    expect((await send("PUT", `editions/${edition.id}/operating-days`, coord, { dates: ["2027-01-09", "2027-01-12"] })).statusCode).toBe(200);
    const preparacao = await send("POST", base(edition.id, six.id), coord, { date: "2027-01-12", kind: "ACTIVITY", title: "Terça", body: "Dia de preparação não recebe diário." });
    expect(preparacao.statusCode).toBe(400);
    expect(preparacao.json().message).toMatch(/preparação/);

    await db.edition.update({ where: { id: edition.id }, data: { status: "CLOSED" } });
    expect((await send("POST", base(edition.id, six.id), coord, relato("Encerrada", "Uma edição encerrada não recebe relato."))).statusCode).toBe(409);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, coord)).statusCode).toBe(200);
    expect((await send("GET", `${base(edition.id, six.id)}?date=2027-01-09`, leadSix)).statusCode).toBe(403);

    const logs = await db.auditLog.findMany({ where: { editionId: edition.id, action: { startsWith: "diary." } } });
    expect(logs.map((item) => item.action)).toEqual(expect.arrayContaining(["diary.created", "diary.edited", "diary.withdrawn", "diary.deleted"]));
    expect(JSON.stringify(logs)).not.toContain(texto);
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
