import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { createApp } from "./app.js";
import { connectDatabase } from "./db.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const origin = "http://localhost:5173";
const migracao = readFileSync(new URL("../../../prisma/migrations/20261218180000_edition_close_and_access_authority/migration.sql", import.meta.url), "utf8");
const bloco = migracao.slice(migracao.indexOf("-- copia-acesso-oficial:inicio"), migracao.indexOf("-- copia-acesso-oficial:fim"));
const corte = bloco.search(/^UPDATE /m);
const copiaAcessos = bloco.slice(0, corte).trim().replace(/;$/, "");
const marcaCoordenacao = bloco.slice(corte).trim().replace(/;$/, "");

let database: EmbeddedPostgres | undefined;
let db: PrismaClient;
let app: Awaited<ReturnType<typeof createApp>>;
let password = "";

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
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/colonia`;
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/colonia") {
    throw new Error("A migração de teste apontou para um destino que não é o Postgres efêmero.");
  }
  const parent = join(root, ".tmp-encerramento-test");
  mkdirSync(parent, { recursive: true });
  const databaseDir = mkdtempSync(join(parent, "pg-"));
  database = new EmbeddedPostgres({
    databaseDir, port, user: "postgres", password: "postgres", persistent: false, onLog: () => {}, onError: () => {},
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
  db = connectDatabase(databaseUrl);
  app = await createApp(db, origin, { authMax: 500 });
}, 180_000);

afterAll(async () => {
  await app?.close();
  await db?.$disconnect();
  await database?.stop();
}, 30_000);

function post(path: string, payload: object, cookie = "") {
  return app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function get(path: string, cookie = "") {
  return app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
}

async function entrar(username: string) {
  const response = await post("auth/login", { username, password });
  expect(response.statusCode).toBe(204);
  return String(response.headers["set-cookie"]).split(";")[0] ?? "";
}

async function reaplicarCopia() {
  await db.$executeRawUnsafe(copiaAcessos);
  await db.$executeRawUnsafe(marcaCoordenacao);
}

test("a cópia oficial não reativa acesso revogado e corrige coordenação sem linha", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const edicao = await db.edition.create({
    data: {
      name: `Cópia ${sufixo}`, year: 2094, status: "ACTIVE",
      startDate: new Date("2094-01-06T00:00:00.000Z"), endDate: new Date("2094-01-20T00:00:00.000Z"),
      ageReferenceDate: new Date("2094-01-09T00:00:00.000Z"),
    },
  });
  const visual = await db.user.create({
    data: { username: `coordenacao.visual.${sufixo}`, passwordHash: await hashPassword(password), volunteer: { create: { fullName: "Coordenação Visual" } } },
  });
  const revogado = await db.user.create({
    data: { username: `revogado.${sufixo}`, passwordHash: await hashPassword(password), volunteer: { create: { fullName: "Acesso Revogado" } } },
  });
  await db.editionAssignment.create({ data: { editionId: edicao.id, volunteerId: visual.volunteerId, role: "COORDINATION", active: true } });
  await db.editionAssignment.create({ data: { editionId: edicao.id, volunteerId: revogado.volunteerId, role: "COORDINATION", active: true } });
  const revogadoEm = new Date("2094-01-02T12:00:00.000Z");
  await db.editionAccess.create({
    data: { editionId: edicao.id, volunteerId: revogado.volunteerId, kind: "COORDINATION", active: false, revokedAt: revogadoEm },
  });

  await reaplicarCopia();
  await reaplicarCopia();

  const acessoVisual = await db.editionAccess.findUniqueOrThrow({
    where: { editionId_volunteerId: { editionId: edicao.id, volunteerId: visual.volunteerId } },
  });
  expect(acessoVisual).toMatchObject({ kind: "COORDINATION", active: true, revokedAt: null });
  expect(await db.editionPermission.count({ where: { volunteerId: visual.volunteerId } })).toBe(0);
  expect(await db.user.findUniqueOrThrow({ where: { id: visual.id } })).toMatchObject({ generalCoordination: true, active: true });

  const acessoRevogado = await db.editionAccess.findUniqueOrThrow({
    where: { editionId_volunteerId: { editionId: edicao.id, volunteerId: revogado.volunteerId } },
  });
  expect(acessoRevogado.active).toBe(false);
  expect(acessoRevogado.revokedAt?.toISOString()).toBe(revogadoEm.toISOString());
  expect(await db.user.findUniqueOrThrow({ where: { id: revogado.id } })).toMatchObject({ generalCoordination: false, active: true });
  expect(await db.editionAssignment.count({ where: { editionId: edicao.id } })).toBe(2);
});

test("o encerramento revoga acessos, preserva registros e não deixa alteração parcial", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const passwordHash = await hashPassword(password);
  const periodo = {
    status: "ACTIVE" as const,
    startDate: new Date("2095-01-06T00:00:00.000Z"),
    endDate: new Date("2095-01-20T00:00:00.000Z"),
    ageReferenceDate: new Date("2095-01-09T00:00:00.000Z"),
  };
  const [atual, outra, instavel] = await Promise.all([
    db.edition.create({ data: { name: `Encerra ${sufixo}`, year: 2095, ...periodo } }),
    db.edition.create({ data: { name: `Segue ${sufixo}`, year: 2096, ...periodo } }),
    db.edition.create({ data: { name: `Instável ${sufixo}`, year: 2097, ...periodo } }),
  ]);
  const coordenacao = await db.user.create({
    data: { username: `coord-encerra-${sufixo}`, passwordHash, generalCoordination: true, volunteer: { create: { fullName: "Coordenação do Encerramento" } } },
  });
  const comum = await db.user.create({
    data: { username: `comum-encerra-${sufixo}`, passwordHash, volunteer: { create: { fullName: "Pessoa Comum" } } },
  });
  const legado = await db.user.create({
    data: { username: `legado-encerra-${sufixo}`, passwordHash, volunteer: { create: { fullName: "Só o Vínculo Antigo" } } },
  });
  for (const editionId of [atual.id, outra.id, instavel.id]) {
    await db.editionAccess.create({ data: { editionId, volunteerId: coordenacao.volunteerId, kind: "COORDINATION", active: true } });
  }
  for (const editionId of [atual.id, outra.id]) {
    await db.editionAccess.create({ data: { editionId, volunteerId: comum.volunteerId, kind: "OPERATIONAL", active: true } });
    await db.editionPermission.create({ data: { editionId, volunteerId: comum.volunteerId, permission: "classrooms:read", scopeKind: "ALL" } });
  }
  const sala = await db.classroom.create({ data: { editionId: atual.id, name: "6 anos", ageGroup: "6", minAge: 6, maxAge: 6, capacity: 12 } });
  const equipe = await db.team.create({ data: { editionId: atual.id, name: "Cozinha" } });
  const crianca = await db.child.create({ data: { fullName: `Lia ${sufixo}`, birthDate: new Date("2089-01-09T00:00:00.000Z") } });
  const matricula = await db.enrollment.create({ data: { editionId: atual.id, childId: crianca.id, classroomId: sala.id, status: "CONFIRMED" } });
  await db.participation.create({ data: { editionId: atual.id, volunteerId: comum.volunteerId, participationFunction: "COORDINATOR", classroomId: sala.id } });
  await db.editionAssignment.create({ data: { editionId: atual.id, volunteerId: legado.volunteerId, role: "CLASS_COORDINATOR", classroomId: sala.id, active: true } });
  await db.attendanceCall.create({ data: { editionId: atual.id, classroomId: sala.id, date: new Date("2095-01-10T00:00:00.000Z") } });
  await db.classroomDiaryEntry.create({
    data: { editionId: atual.id, classroomId: sala.id, date: new Date("2095-01-10T00:00:00.000Z"), kind: "ACTIVITY", title: "Manhã", body: "Registro preservado", createdById: coordenacao.id },
  });
  await db.occurrence.create({ data: { enrollmentId: matricula.id, createdBy: coordenacao.id, description: "Ocorrência preservada" } });
  await db.activity.create({
    data: { editionId: atual.id, title: "Chegada", date: new Date("2095-01-10T00:00:00.000Z"), startTime: "08:00", endTime: "08:40", origin: "GENERAL", wholeEdition: true, createdById: coordenacao.id },
  });
  await db.task.create({ data: { editionId: atual.id, title: "Levar fruta", details: "Preservar", createdById: coordenacao.id, targetTeamId: equipe.id, status: "READY" } });
  await db.ledgerEntry.create({
    data: { editionId: atual.id, direction: "IN", amount: "10.00", description: "Apoio", occurredOn: new Date("2095-01-10T00:00:00.000Z"), category: "doacao", createdById: coordenacao.id },
  });
  await db.sponsor.create({ data: { editionId: atual.id, name: "Padaria", promisedSupport: "Pão", createdById: coordenacao.id } });
  await db.auditLog.create({ data: { actorId: coordenacao.id, editionId: atual.id, action: "registro.anterior" } });

  const antes = {
    criancas: await db.child.count({ where: { id: crianca.id } }),
    matriculas: await db.enrollment.count({ where: { editionId: atual.id } }),
    participacoes: await db.participation.count({ where: { editionId: atual.id } }),
    turmas: await db.classroom.count({ where: { editionId: atual.id } }),
    equipes: await db.team.count({ where: { editionId: atual.id } }),
    chamadas: await db.attendanceCall.count({ where: { editionId: atual.id } }),
    diarios: await db.classroomDiaryEntry.count({ where: { editionId: atual.id } }),
    ocorrencias: await db.occurrence.count({ where: { enrollmentId: matricula.id } }),
    cronogramas: await db.activity.count({ where: { editionId: atual.id } }),
    tarefas: await db.task.count({ where: { editionId: atual.id } }),
    financeiro: await db.ledgerEntry.count({ where: { editionId: atual.id } }),
    patrocinadores: await db.sponsor.count({ where: { editionId: atual.id } }),
    permissoes: await db.editionPermission.count({ where: { editionId: atual.id } }),
    vinculos: await db.editionAssignment.count({ where: { editionId: atual.id } }),
    contas: await db.user.count({ where: { id: { in: [coordenacao.id, comum.id, legado.id] }, active: true } }),
  };

  const comumCookie = await entrar(comum.username);
  const primeira = await entrar(coordenacao.username);
  const segunda = await entrar(coordenacao.username);
  expect(await db.session.count({ where: { userId: coordenacao.id } })).toBe(2);
  const sessoes = await db.session.count({ where: { userId: coordenacao.id } });

  const previa = await get(`editions/${atual.id}/close-preview`, primeira);
  expect(previa.statusCode).toBe(200);
  expect(previa.json()).toMatchObject({ name: atual.name, year: 2095, activeAccesses: 2, classrooms: 1, teams: 1 });
  expect((await post(`editions/${atual.id}/close`, { confirmation: "ENCERRAR" }, comumCookie)).statusCode).toBe(403);
  expect((await post(`editions/${atual.id}/close`, { confirmation: "encerrar" }, primeira)).statusCode).toBe(400);
  expect((await db.edition.findUniqueOrThrow({ where: { id: atual.id } })).status).toBe("ACTIVE");

  const falha = await createApp(db, origin, {
    authMax: 500,
    beforeEditionCloseCommit: async () => { throw new Error("falha proposta no encerramento"); },
  });
  try {
    const resposta = await falha.inject({
      method: "POST", url: `/api/v1/editions/${instavel.id}/close`,
      headers: { origin, cookie: primeira, "content-type": "application/json" },
      payload: { confirmation: "ENCERRAR" },
    });
    expect(resposta.statusCode).toBe(500);
  } finally {
    await falha.close();
  }
  expect((await db.edition.findUniqueOrThrow({ where: { id: instavel.id } })).status).toBe("ACTIVE");
  expect(await db.editionAccess.count({ where: { editionId: instavel.id, active: true } })).toBe(1);
  expect(await db.auditLog.count({ where: { editionId: instavel.id, action: "edition.closed" } })).toBe(0);

  const encerrado = await post(`editions/${atual.id}/close`, { confirmation: "ENCERRAR" }, primeira);
  expect(encerrado.statusCode).toBe(200);
  const gravada = await db.edition.findUniqueOrThrow({ where: { id: atual.id } });
  expect(gravada).toMatchObject({ status: "CLOSED", closedById: coordenacao.id, closeJustification: "Encerramento confirmado." });
  expect(gravada.closedAt).toBeTruthy();
  expect(await db.editionAccess.count({ where: { editionId: atual.id, active: true } })).toBe(0);
  expect(await db.editionAccess.count({ where: { editionId: outra.id, active: true } })).toBe(2);
  expect(await db.user.count({ where: { id: { in: [coordenacao.id, comum.id] }, active: true } })).toBe(2);
  expect((await db.user.findUniqueOrThrow({ where: { id: coordenacao.id } })).generalCoordination).toBe(true);
  expect(await db.session.count({ where: { userId: coordenacao.id } })).toBe(sessoes);

  for (const cookie of [primeira, segunda, comumCookie]) {
    expect((await get(`editions/${atual.id}/classrooms`, cookie)).statusCode).toBe(403);
    expect((await get(`editions/${atual.id}/children`, cookie)).statusCode).toBe(403);
    expect((await get(`editions/${atual.id}`, cookie)).statusCode).toBe(403);
    expect((await get(`editions/${atual.id}/organization`, cookie)).statusCode).toBe(403);
  }
  expect((await get(`editions/${atual.id}/classrooms`, "")).statusCode).toBe(401);
  expect((await get(`editions/${outra.id}/classrooms`, primeira)).statusCode).toBe(200);
  expect((await get(`editions/${outra.id}/classrooms`, comumCookie)).statusCode).toBe(200);
  expect((await get(`editions/${atual.id}/classrooms`, await entrar(legado.username))).statusCode).toBe(403);

  const perfil = await get("auth/me", primeira);
  expect(perfil.json().generalCoordination).toBe(true);
  expect(perfil.json().editions.map((item: { id: string }) => item.id)).toContain(outra.id);
  expect(perfil.json().editions.map((item: { id: string }) => item.id)).not.toContain(atual.id);
  const catalogo = await get("editions", primeira);
  expect(catalogo.statusCode).toBe(200);
  expect(catalogo.json().find((item: { id: string }) => item.id === atual.id)).toMatchObject({ status: "CLOSED" });

  expect((await post(`editions/${atual.id}/close`, { confirmation: "ENCERRAR" }, primeira)).statusCode).toBe(403);
  expect(await db.auditLog.count({ where: { editionId: atual.id, action: "edition.closed" } })).toBe(1);
  expect((await post(`editions/${atual.id}/access`, { volunteerId: legado.volunteerId, active: true, grants: [] }, primeira)).statusCode).toBe(409);

  const criada = await post("editions", { year: 2098, name: `Futura ${sufixo}` }, primeira);
  expect(criada.statusCode).toBe(201);
  const novaId = criada.json().id as string;
  expect(await db.editionAccess.findUnique({
    where: { editionId_volunteerId: { editionId: novaId, volunteerId: coordenacao.volunteerId } },
  })).toMatchObject({ kind: "COORDINATION", active: true });
  expect(await db.editionAccess.findUnique({
    where: { editionId_volunteerId: { editionId: atual.id, volunteerId: coordenacao.volunteerId } },
  })).toMatchObject({ active: false });
  const depois = await get("auth/me", primeira);
  const selecionaveis = depois.json().editions.map((item: { id: string }) => item.id);
  expect(selecionaveis).toContain(novaId);
  expect(selecionaveis).not.toContain(atual.id);

  expect(await db.child.count({ where: { id: crianca.id } })).toBe(antes.criancas);
  expect(await db.enrollment.count({ where: { editionId: atual.id } })).toBe(antes.matriculas);
  expect(await db.participation.count({ where: { editionId: atual.id } })).toBe(antes.participacoes);
  expect(await db.classroom.count({ where: { editionId: atual.id } })).toBe(antes.turmas);
  expect(await db.team.count({ where: { editionId: atual.id } })).toBe(antes.equipes);
  expect(await db.attendanceCall.count({ where: { editionId: atual.id } })).toBe(antes.chamadas);
  expect(await db.classroomDiaryEntry.count({ where: { editionId: atual.id } })).toBe(antes.diarios);
  expect(await db.occurrence.count({ where: { enrollmentId: matricula.id } })).toBe(antes.ocorrencias);
  expect(await db.activity.count({ where: { editionId: atual.id } })).toBe(antes.cronogramas);
  expect(await db.task.count({ where: { editionId: atual.id } })).toBe(antes.tarefas);
  expect(await db.ledgerEntry.count({ where: { editionId: atual.id } })).toBe(antes.financeiro);
  expect(await db.sponsor.count({ where: { editionId: atual.id } })).toBe(antes.patrocinadores);
  expect(await db.editionPermission.count({ where: { editionId: atual.id } })).toBe(antes.permissoes);
  expect(await db.editionAssignment.count({ where: { editionId: atual.id } })).toBe(antes.vinculos);
  expect(await db.user.count({ where: { id: { in: [coordenacao.id, comum.id, legado.id] }, active: true } })).toBe(antes.contas);
  expect(await db.auditLog.count({ where: { editionId: atual.id, action: "registro.anterior" } })).toBe(1);
});
