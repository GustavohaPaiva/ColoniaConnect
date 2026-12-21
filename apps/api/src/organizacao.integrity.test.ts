import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { createApp } from "./app.js";
import { aplicarAjusteEdicao2027 } from "./ajuste-edicao-2027.js";
import { concederAcessoDePapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const origin = "http://localhost:5173";

let database: EmbeddedPostgres | undefined;
let databaseUrl = "";
let db: PrismaClient;
let app: Awaited<ReturnType<typeof createApp>>;
let password = "";
let passwordHash = "";

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv) {
  try {
    return execFileSync(command, args, { cwd: root, env, encoding: "utf8" });
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string };
    throw new Error([failure.stderr, failure.stdout, failure.message].filter(Boolean).join("\n"));
  }
}

beforeAll(async () => {
  const port = await freePort();
  databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/colonia`;
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/colonia") {
    throw new Error("A migração de teste apontou para um destino que não é o Postgres efêmero.");
  }
  const parent = join(root, ".tmp-organizacao-test");
  mkdirSync(parent, { recursive: true });
  const databaseDir = mkdtempSync(join(parent, "pg-"));
  database = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password: "postgres",
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await database.initialise();
  await database.start();
  await database.createDatabase("colonia");
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: databaseUrl, MIGRATION_DATABASE_URL: databaseUrl };
  delete env.SHADOW_DATABASE_URL;
  const conferido = run(process.execPath, ["--input-type=module", "-e", [
    "import \"dotenv/config\";",
    "const url = new URL(process.env.MIGRATION_DATABASE_URL || \"\");",
    "if (url.hostname !== \"127.0.0.1\" || url.pathname !== \"/colonia\") { console.error(\"destino-recusado\"); process.exit(1); }",
    "console.log(\"destino-local\");",
  ].join("\n")], env);
  if (!conferido.includes("destino-local")) throw new Error("A migração não ficou restrita ao Postgres efêmero.");
  run(join(root, "node_modules", ".bin", "prisma"), ["migrate", "deploy"], env);
  password = `senha-local-${randomUUID().slice(0, 8)}-ok`;
  passwordHash = await hashPassword(password);
  db = connectDatabase(databaseUrl);
  app = await createApp(db, origin, { authMax: 500 });
}, 180_000);

afterAll(async () => {
  await app?.close();
  await db?.$disconnect();
  await database?.stop();
}, 30_000);

function post(path: string, payload: object, cookie = "") {
  return app.inject({
    method: "POST",
    url: `/api/v1/${path}`,
    headers: { origin, cookie, "content-type": "application/json" },
    payload,
  });
}

function patch(path: string, payload: object, cookie: string) {
  return app.inject({
    method: "PATCH",
    url: `/api/v1/${path}`,
    headers: { origin, cookie, "content-type": "application/json" },
    payload,
  });
}

function get(path: string, cookie: string) {
  return app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
}

function remove(path: string, cookie: string) {
  return app.inject({ method: "DELETE", url: `/api/v1/${path}`, headers: { origin, cookie } });
}

async function entrar(username: string) {
  const response = await post("auth/login", { username, password });
  expect(response.statusCode).toBe(204);
  return String(response.headers["set-cookie"]).split(";")[0] ?? "";
}

async function coordenacao(nome: string) {
  const user = await db.user.create({
    data: { username: nome, passwordHash, volunteer: { create: { fullName: `Coordenação ${nome}` } } },
  });
  return user;
}

async function edicao(year: number, name: string, status: "DRAFT" | "ACTIVE" | "CLOSED" = "ACTIVE") {
  return db.edition.create({
    data: {
      year,
      name,
      status,
      startDate: new Date(`${year}-01-06T00:00:00.000Z`),
      endDate: new Date(`${year}-01-20T00:00:00.000Z`),
      ageReferenceDate: new Date(`${year}-01-09T00:00:00.000Z`),
    },
  });
}

test("a edição nova começa vazia e a organização respeita faixa, capacidade, histórico e isolamento", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const responsavel = await coordenacao(`org-${sufixo}`);
  const base = await edicao(2094, `Base ${sufixo}`);
  await db.editionAssignment.create({ data: { editionId: base.id, volunteerId: responsavel.volunteerId, role: "COORDINATION" } });
  await concederAcessoDePapel(db, base.id, responsavel.volunteerId, "COORDINATION");
  const cookie = await entrar(responsavel.username);
  const outraPessoa = await coordenacao(`fora-${sufixo}`);
  const cookieFora = await entrar(outraPessoa.username);

  const criada = await post("editions", { year: 2095, name: `Nova ${sufixo}` }, cookie);
  expect(criada.statusCode).toBe(201);
  const novaId = criada.json().id as string;
  expect((await get(`editions/${novaId}/organization`, cookie)).json()).toMatchObject({ classrooms: [], teams: [] });
  expect((await post(`editions/${novaId}/structure`, {}, cookie)).statusCode).toBe(404);
  expect(await db.classroom.count({ where: { editionId: novaId } })).toBe(0);
  expect(await db.team.count({ where: { editionId: novaId } })).toBe(0);

  const cinco = await post(`editions/${base.id}/classrooms`, { name: "5 anos", minAge: 5, maxAge: 5, capacity: 20 }, cookie);
  expect(cinco.statusCode).toBe(201);
  const seis = await post(`editions/${base.id}/classrooms`, { name: "6 anos", minAge: 6, maxAge: 6, capacity: 20 }, cookie);
  expect(seis.statusCode).toBe(201);
  const oito = await post(`editions/${base.id}/classrooms`, { name: "8 anos", minAge: 8, maxAge: 8, capacity: 2 }, cookie);
  expect(oito.statusCode).toBe(201);
  expect((await post(`editions/${base.id}/classrooms`, { name: "6 e 7 anos", minAge: 6, maxAge: 7, capacity: 10 }, cookie)).json().message).toMatch(/coincide/);
  expect((await post(`editions/${base.id}/classrooms`, { name: "6 anos", minAge: 9, maxAge: 9, capacity: 10 }, cookie)).json().message).toMatch(/nome/);

  const sobrepostaInativa = await post(`editions/${base.id}/classrooms`, { name: "Apoio etário", minAge: 12, maxAge: 12, capacity: 10 }, cookie);
  expect(sobrepostaInativa.statusCode).toBe(201);
  const apoioId = sobrepostaInativa.json().id as string;
  expect((await post(`editions/${base.id}/classrooms/${apoioId}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  expect((await patch(`editions/${base.id}/classrooms/${apoioId}`, { name: "Apoio etário", minAge: 6, maxAge: 6, capacity: 10 }, cookie)).statusCode).toBe(200);
  expect((await post(`editions/${base.id}/classrooms/${apoioId}/activation`, { active: true }, cookie)).json().message).toMatch(/coincide/);
  expect((await patch(`editions/${base.id}/classrooms/${apoioId}`, { name: "Apoio etário", minAge: 12, maxAge: 12, capacity: 10 }, cookie)).statusCode).toBe(200);
  expect((await post(`editions/${base.id}/classrooms/${apoioId}/activation`, { active: true }, cookie)).statusCode).toBe(200);

  const crianca = await db.child.create({ data: { fullName: "Bia Seis Teste", birthDate: new Date("2088-01-09T00:00:00.000Z") } });
  const outraCrianca = await db.child.create({ data: { fullName: "Caio Seis Teste", birthDate: new Date("2088-01-09T00:00:00.000Z") } });
  const seisId = seis.json().id as string;
  await db.enrollment.createMany({ data: [
    { editionId: base.id, childId: crianca.id, classroomId: seisId, status: "CONFIRMED" },
    { editionId: base.id, childId: outraCrianca.id, classroomId: seisId, status: "RESERVED" },
  ] });
  expect((await patch(`editions/${base.id}/classrooms/${seisId}`, { name: "6 anos", minAge: 6, maxAge: 6, capacity: 1 }, cookie)).json().message).toMatch(/vagas já ocupadas/);
  expect((await patch(`editions/${base.id}/classrooms/${seisId}`, { name: "6 anos", minAge: 7, maxAge: 7, capacity: 20 }, cookie)).json().message).toMatch(/matrículas vigentes/);
  expect((await patch(`editions/${base.id}/classrooms/${seisId}`, { name: "Seis anos", minAge: 6, maxAge: 6, capacity: 2 }, cookie)).statusCode).toBe(200);
  expect(await db.enrollment.count({ where: { classroomId: seisId, status: "CONFIRMED" } })).toBe(1);

  const livre = await post(`editions/${base.id}/classrooms`, { name: "Livre", minAge: 10, maxAge: 10, capacity: 8 }, cookie);
  expect((await remove(`editions/${base.id}/classrooms/${livre.json().id}`, cookie)).statusCode).toBe(204);
  const exclusaoComHistorico = await remove(`editions/${base.id}/classrooms/${seisId}`, cookie);
  expect(exclusaoComHistorico.json().message).toMatch(/matrícula/);
  expect(exclusaoComHistorico.json().message).not.toMatch(/Desative/);
  expect((await post(`editions/${base.id}/classrooms/${seisId}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  const organizacao = (await get(`editions/${base.id}/organization`, cookie)).json();
  expect(organizacao.classrooms.find((item: { id: string }) => item.id === seisId)).toBeUndefined();
  expect(organizacao.inactiveClassrooms.find((item: { id: string }) => item.id === seisId)).toMatchObject({ name: "Seis anos" });
  expect(await db.classroom.findUnique({ where: { id: seisId } })).toMatchObject({ active: false });
  expect(await db.enrollment.count({ where: { classroomId: seisId } })).toBe(2);
  const semVaga = await post(`editions/${base.id}/children`, {
    fullName: "Davi Seis Teste",
    birthDate: "2088-01-09",
    guardian: { fullName: "Helena Souza Silva", relationship: "mãe", phone: "11987654321" },
  }, cookie);
  expect(semVaga.statusCode).toBe(409);
  expect(semVaga.json().message).toMatch(/Não há turma para 6 anos/);

  const cozinha = await post(`editions/${base.id}/teams`, { name: "Cozinha" }, cookie);
  expect(cozinha.statusCode).toBe(201);
  expect((await post(`editions/${base.id}/teams`, { name: " Financeiro " }, cookie)).json().message).toMatch(/módulo/);
  const voluntario = await db.volunteer.create({ data: { fullName: "Membro da Cozinha" } });
  const outro = await db.volunteer.create({ data: { fullName: "Apoio da Cozinha" } });
  await db.editionAssignment.create({ data: { editionId: base.id, volunteerId: voluntario.id, role: "KITCHEN", teamId: cozinha.json().id } });
  await db.participation.create({
    data: { editionId: base.id, volunteerId: voluntario.id, participationFunction: "VOLUNTEER", teamId: cozinha.json().id },
  });
  await db.participation.create({
    data: { editionId: base.id, volunteerId: outro.id, participationFunction: "SUPPORT", teamId: cozinha.json().id },
  });
  const comMembros = (await get(`editions/${base.id}/organization`, cookie)).json();
  expect(comMembros.teams.find((item: { id: string }) => item.id === cozinha.json().id)).toMatchObject({ members: 2, active: true });
  const exclusaoEquipe = await remove(`editions/${base.id}/teams/${cozinha.json().id}`, cookie);
  expect(exclusaoEquipe.json().message).toMatch(/participaç/);
  expect(exclusaoEquipe.json().message).not.toMatch(/Desative/);
  expect((await post(`editions/${base.id}/teams/${cozinha.json().id}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  expect((await post(`editions/${novaId}/teams`, { name: "Cozinha" }, cookie)).statusCode).toBe(201);
  expect((await get(`editions/${novaId}/organization`, cookie)).json().classrooms).toEqual([]);
  expect((await get(`editions/${base.id}/organization`, cookieFora)).statusCode).toBe(403);

  const encerrada = await edicao(2096, `Encerrada ${sufixo}`, "CLOSED");
  await db.editionAssignment.create({ data: { editionId: encerrada.id, volunteerId: responsavel.volunteerId, role: "COORDINATION" } });
  expect((await post(`editions/${encerrada.id}/classrooms`, { name: "9 anos", minAge: 9, maxAge: 9, capacity: 10 }, cookie)).json().message).toMatch(/encerrada/);

  const auditoria = await db.auditLog.findMany({ where: { editionId: base.id, action: { in: ["classroom.created", "classroom.updated", "classroom.deactivated", "team.created", "team.deactivated"] } } });
  expect(auditoria.map((item) => item.action)).toEqual(expect.arrayContaining(["classroom.created", "classroom.updated", "classroom.deactivated", "team.created", "team.deactivated"]));
  expect(await db.enrollment.count({ where: { classroomId: seisId } })).toBe(2);
});

test("o banco recusa faixa sobreposta e matrícula em turma inativa", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const atual = await edicao(2097, `Restrição ${sufixo}`);
  const sala = await db.classroom.create({ data: { editionId: atual.id, name: "7 anos", ageGroup: "7", minAge: 7, maxAge: 7, capacity: 10 } });
  await expect(db.classroom.create({
    data: { editionId: atual.id, name: "Sete repetida", ageGroup: "7-8", minAge: 7, maxAge: 8, capacity: 10 },
  })).rejects.toThrow(/faixa_etaria_sobreposta|coincide/);
  await db.classroom.update({ where: { id: sala.id }, data: { active: false } });
  const crianca = await db.child.create({ data: { fullName: "Eva Sete Teste", birthDate: new Date("2090-01-09T00:00:00.000Z") } });
  await expect(db.enrollment.create({
    data: { editionId: atual.id, childId: crianca.id, classroomId: sala.id, status: "WAITLISTED" },
  })).rejects.toThrow(/matricula_em_turma_inativa|inativa/);
  await db.classroom.create({ data: { editionId: atual.id, name: "4 anos", ageGroup: "4", minAge: 4, maxAge: 4, capacity: 10, active: false } });
  await db.classroom.create({ data: { editionId: atual.id, name: "Quatro reserva", ageGroup: "4", minAge: 4, maxAge: 4, capacity: 10, active: true } });
});

test("o script de 2027 ajusta só a faixa compatível e só remove Financeiro sem dependência", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const compativel = await edicao(2027, `Compatível ${sufixo}`);
  const bloqueada = await edicao(2027, `Bloqueada ${sufixo}`);
  const antiga = await edicao(2026, `Antiga ${sufixo}`);
  const turmaCompativel = await db.classroom.create({
    data: { editionId: compativel.id, name: "5 anos", ageGroup: "4-5", minAge: 4, maxAge: 5, capacity: 20 },
  });
  const turmaBloqueada = await db.classroom.create({
    data: { editionId: bloqueada.id, name: "5 anos", ageGroup: "4-5", minAge: 4, maxAge: 5, capacity: 20 },
  });
  const turmaAntiga = await db.classroom.create({
    data: { editionId: antiga.id, name: "5 anos", ageGroup: "4-5", minAge: 4, maxAge: 5, capacity: 20 },
  });
  const cinco = await db.child.create({ data: { fullName: "Ana Cinco Teste", birthDate: new Date("2022-01-09T00:00:00.000Z") } });
  const quatro = await db.child.create({ data: { fullName: "Lia Quatro Teste", birthDate: new Date("2023-01-09T00:00:00.000Z") } });
  await db.enrollment.create({ data: { editionId: compativel.id, childId: cinco.id, classroomId: turmaCompativel.id, status: "CONFIRMED" } });
  await db.enrollment.create({ data: { editionId: bloqueada.id, childId: quatro.id, classroomId: turmaBloqueada.id, status: "CONFIRMED" } });
  const financeiroLivre = await db.team.create({ data: { editionId: compativel.id, name: "Financeiro" } });
  const financeiroPreso = await db.team.create({ data: { editionId: bloqueada.id, name: "Financeiro" } });
  const financeiroAntigo = await db.team.create({ data: { editionId: antiga.id, name: "Financeiro" } });
  const pessoa = await db.volunteer.create({ data: { fullName: "Pessoa do Financeiro" } });
  await db.editionAssignment.create({ data: { editionId: bloqueada.id, volunteerId: pessoa.id, role: "FINANCE", teamId: financeiroPreso.id } });

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const linhas = await aplicarAjusteEdicao2027({ query: (text, values) => client.query(text, values) });
    expect(linhas.some((linha) => linha.startsWith("turma_5_anos=ajustada") && linha.includes(turmaCompativel.id))).toBe(true);
    expect(linhas.some((linha) => linha.includes(turmaBloqueada.id) && linha.includes("recusada"))).toBe(true);
    expect(linhas.some((linha) => linha.includes("equipe_financeiro=removida") && linha.includes(financeiroLivre.id))).toBe(true);
    expect(linhas.some((linha) => linha.includes("equipe_financeiro=mantida") && linha.includes(financeiroPreso.id))).toBe(true);
  } finally {
    await client.end();
  }

  const ajustada = await db.classroom.findUniqueOrThrow({ where: { id: turmaCompativel.id } });
  expect(ajustada).toMatchObject({ minAge: 5, maxAge: 5, ageGroup: "5" });
  const preservada = await db.classroom.findUniqueOrThrow({ where: { id: turmaBloqueada.id } });
  expect(preservada).toMatchObject({ minAge: 4, maxAge: 5 });
  const anoAnterior = await db.classroom.findUniqueOrThrow({ where: { id: turmaAntiga.id } });
  expect(anoAnterior).toMatchObject({ minAge: 4, maxAge: 5 });
  expect(await db.team.findUnique({ where: { id: financeiroLivre.id } })).toBeNull();
  expect(await db.team.findUnique({ where: { id: financeiroPreso.id } })).not.toBeNull();
  expect(await db.team.findUnique({ where: { id: financeiroAntigo.id } })).not.toBeNull();
  expect(await db.enrollment.count({ where: { classroomId: turmaCompativel.id, status: "CONFIRMED" } })).toBe(1);
});
