import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { createApp } from "./app.js";
import { concederAcessoDePapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import { aplicarEscritas } from "./distribuicao-aplicacao.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const origin = "http://localhost:5173";

let database: EmbeddedPostgres | undefined;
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
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/colonia`;
  const target = new URL(databaseUrl);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/colonia") {
    throw new Error("A migração de teste apontou para um destino que não é o Postgres efêmero.");
  }
  const parent = join(root, ".tmp-distribuicao-test");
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
  return app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function patch(path: string, payload: object, cookie: string) {
  return app.inject({ method: "PATCH", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function put(path: string, payload: object, cookie: string) {
  return app.inject({ method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function get(path: string, cookie = "") {
  return app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
}

async function entrar(username: string) {
  const response = await post("auth/login", { username, password });
  expect(response.statusCode).toBe(204);
  return String(response.headers["set-cookie"]).split(";")[0] ?? "";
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

async function conta(nome: string, editionId: string, role: "COORDINATION" | "MONITOR" | "RECREATION", permissoes: string[] = []) {
  const user = await db.user.create({
    data: { username: nome, passwordHash, volunteer: { create: { fullName: `Pessoa ${nome}` } } },
  });
  await db.editionAssignment.create({ data: { editionId, volunteerId: user.volunteerId, role, active: true } });
  await concederAcessoDePapel(db, editionId, user.volunteerId, role);
  for (const permission of permissoes) {
    await db.editionPermission.create({ data: { editionId, volunteerId: user.volunteerId, permission, scopeKind: "ALL" } });
  }
  return user;
}

async function pessoa(fullName: string) {
  return db.volunteer.create({ data: { fullName } });
}

async function sala(editionId: string, name: string, minAge: number, active = true) {
  return db.classroom.create({
    data: { editionId, name, ageGroup: String(minAge), minAge, maxAge: minAge, capacity: 20, active },
  });
}

test("a distribuição exige permissão da edição, não cria acesso e para na edição encerrada", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const atual = await edicao(2120, `Permissão ${sufixo}`);
  const vizinha = await edicao(2121, `Vizinha ${sufixo}`);
  const encerrada = await edicao(2122, `Encerrada ${sufixo}`, "CLOSED");
  const responsavel = await conta(`coord-${sufixo}`, atual.id, "COORDINATION");
  await db.editionAssignment.create({ data: { editionId: encerrada.id, volunteerId: responsavel.volunteerId, role: "COORDINATION" } });
  const cookie = await entrar(responsavel.username);
  const leitura = await conta(`leitura-${sufixo}`, atual.id, "RECREATION", ["editions:read"]);
  const editor = await conta(`editor-${sufixo}`, atual.id, "RECREATION", ["editions:read", "editions:edit"]);
  const monitor = await conta(`monitor-${sufixo}`, atual.id, "MONITOR", ["schedule:read"]);
  const vizinho = await conta(`vizinho-${sufixo}`, vizinha.id, "RECREATION", ["editions:read", "editions:edit"]);
  const cookieLeitura = await entrar(leitura.username);
  const cookieEditor = await entrar(editor.username);
  const cookieMonitor = await entrar(monitor.username);
  const cookieVizinho = await entrar(vizinho.username);
  const equipe = await db.team.create({ data: { editionId: atual.id, name: "Cozinha" } });
  const voluntario = await pessoa("Helena Coordenação Local");

  expect((await get(`editions/${atual.id}/distribution`)).statusCode).toBe(401);
  expect((await get(`editions/${atual.id}/distribution`, cookieVizinho)).statusCode).toBe(403);
  expect((await get(`editions/${atual.id}/distribution`, cookieMonitor)).statusCode).toBe(403);
  expect((await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [voluntario.id],
    destination: { kind: "team", id: equipe.id },
    participationFunction: "COORDINATOR",
  }, cookieLeitura)).statusCode).toBe(403);
  expect((await get(`editions/${atual.id}/distribution`, cookieLeitura)).statusCode).toBe(200);

  const usuarios = await db.user.count();
  const acessos = await db.editionAccess.count();
  const permissoes = await db.editionPermission.count();
  const vinculos = await db.editionAssignment.count();
  const igor = await pessoa("Igor Apoio Local");
  const comSenha = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [voluntario.id],
    destination: { kind: "team", id: equipe.id },
    participationFunction: "VOLUNTEER",
    password,
  }, cookieEditor);
  expect(comSenha.statusCode).toBe(400);
  expect(await db.participation.count({ where: { volunteerId: voluntario.id } })).toBe(0);
  const lote = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [voluntario.id, igor.id],
    destination: { kind: "team", id: equipe.id },
    participationFunction: "COORDINATOR",
  }, cookieEditor);
  expect(lote.statusCode).toBe(400);
  expect(lote.json().message).toMatch(/uma pessoa por destino/);

  const criada = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [voluntario.id],
    destination: { kind: "team", id: equipe.id },
    participationFunction: "COORDINATOR",
  }, cookieEditor);
  expect(criada.statusCode).toBe(201);
  expect(await db.user.count()).toBe(usuarios);
  expect(await db.editionAccess.count()).toBe(acessos);
  expect(await db.editionPermission.count()).toBe(permissoes);
  expect(await db.editionAssignment.count()).toBe(vinculos);
  expect(await db.user.findFirst({ where: { volunteerId: voluntario.id } })).toBeNull();
  expect(await db.participation.count({ where: { volunteerId: voluntario.id, participationFunction: "COORDINATOR", active: true } })).toBe(1);

  expect((await post(`editions/${encerrada.id}/distribution`, {
    volunteerIds: [voluntario.id],
    destination: { kind: "team", id: equipe.id },
    participationFunction: "VOLUNTEER",
  }, cookie)).json().message).toMatch(/encerrada/);
  expect((await get(`editions/${encerrada.id}/distribution`, cookie)).statusCode).toBe(200);
  expect(await db.participation.count({ where: { editionId: encerrada.id } })).toBe(0);
});

test("o lote distribui várias pessoas, isola a edição e não ocupa vaga de criança", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const atual = await edicao(2123, `Lote ${sufixo}`);
  const paralela = await edicao(2124, `Paralela ${sufixo}`);
  const responsavel = await conta(`lote-${sufixo}`, atual.id, "COORDINATION");
  const cookie = await entrar(responsavel.username);
  const turma = await sala(atual.id, "6 anos", 6);
  const inativa = await sala(atual.id, "8 anos", 8, false);
  const cozinha = await db.team.create({ data: { editionId: atual.id, name: "Cozinha" } });
  const recreacao = await db.team.create({ data: { editionId: atual.id, name: "Recreação" } });
  const financeiro = await db.team.create({ data: { editionId: atual.id, name: "Financeiro" } });
  const outraEquipe = await db.team.create({ data: { editionId: paralela.id, name: "Cozinha" } });
  const ana = await pessoa("Ana Lima Lote");
  const bia = await pessoa("Bia Costa Lote");
  const caio = await pessoa("Caio Nunes Lote");
  const crianca = await db.child.create({ data: { fullName: "Davi Seis Lote", birthDate: new Date("2117-01-09T00:00:00.000Z") } });
  await db.enrollment.create({ data: { editionId: atual.id, childId: crianca.id, classroomId: turma.id, status: "CONFIRMED" } });

  const lote = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [ana.id, bia.id, caio.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "VOLUNTEER",
  }, cookie);
  expect(lote.statusCode).toBe(201);
  expect(lote.json().participationIds).toHaveLength(3);
  const monitor = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [ana.id],
    destination: { kind: "classroom", id: turma.id },
    participationFunction: "MONITOR",
  }, cookie);
  expect(monitor.statusCode).toBe(201);

  const apoioAntes = await db.participation.count({ where: { editionId: atual.id, participationFunction: "SUPPORT" } });
  const repetido = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [ana.id, bia.id, caio.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "SUPPORT",
  }, cookie);
  expect(repetido.statusCode).toBe(409);
  expect(repetido.json().message).toMatch(/já participam/);
  expect(await db.participation.count({ where: { editionId: atual.id, participationFunction: "SUPPORT" } })).toBe(apoioAntes);

  expect((await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [bia.id],
    destination: { kind: "classroom", id: inativa.id },
    participationFunction: "VOLUNTEER",
  }, cookie)).json().message).toMatch(/inativo/);
  expect((await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [bia.id],
    destination: { kind: "team", id: financeiro.id },
    participationFunction: "VOLUNTEER",
  }, cookie)).json().message).toMatch(/Financeiro/);
  expect(await db.participation.count({ where: { teamId: financeiro.id } })).toBe(0);
  expect(await db.participation.count({ where: { classroomId: inativa.id } })).toBe(0);

  expect((await post(`editions/${paralela.id}/distribution`, {
    volunteerIds: [ana.id],
    destination: { kind: "team", id: outraEquipe.id },
    participationFunction: "COORDINATOR",
  }, cookie)).statusCode).toBe(201);

  const retrato = (await get(`editions/${atual.id}/distribution`, cookie)).json();
  const cadastrados = await db.volunteer.count();
  expect(retrato.summary).toMatchObject({ registered: cadastrados, distributed: 3, undistributed: cadastrados - 3, withoutCoordinator: 3 });
  const participacoesAna = retrato.people.find((item: { volunteerId: string }) => item.volunteerId === ana.id).participations;
  expect(participacoesAna).toHaveLength(2);
  expect(participacoesAna.every((item: { destination: { id: string } }) => item.destination.id !== outraEquipe.id)).toBe(true);
  const paralelaJson = (await get(`editions/${paralela.id}/distribution`, cookie)).json();
  expect(paralelaJson.people.find((item: { volunteerId: string }) => item.volunteerId === ana.id).participations).toEqual([
    expect.objectContaining({ participationFunction: "COORDINATOR", active: true }),
  ]);

  const organizacao = (await get(`editions/${atual.id}/organization`, cookie)).json();
  expect(organizacao.classrooms.find((item: { id: string }) => item.id === turma.id)).toMatchObject({
    occupied: 1,
    capacity: 20,
    coordinator: null,
  });
  expect(organizacao.classrooms.find((item: { id: string }) => item.id === turma.id).roster).toHaveLength(1);
  expect(organizacao.teams.find((item: { id: string }) => item.id === cozinha.id)).toMatchObject({ members: 3, coordinator: null });
  expect(organizacao.teams.find((item: { id: string }) => item.id === cozinha.id).roster).toHaveLength(3);
  expect(organizacao.teams.find((item: { id: string }) => item.id === recreacao.id).roster).toEqual([]);
  expect((await get(`editions/${paralela.id}/organization`, cookie)).json().teams.find((item: { id: string }) => item.id === outraEquipe.id).coordinator.fullName).toBe("Ana Lima Lote");
  expect(await db.editionAssignment.count({ where: { volunteerId: { in: [ana.id, bia.id, caio.id] } } })).toBe(0);
  expect(await db.user.count({ where: { volunteerId: { in: [ana.id, bia.id, caio.id] } } })).toBe(0);
});

test("a substituição de coordenador é explícita, transacional e a remoção preserva o histórico", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const atual = await edicao(2125, `Troca ${sufixo}`);
  const responsavel = await conta(`troca-${sufixo}`, atual.id, "COORDINATION");
  const cookie = await entrar(responsavel.username);
  const cozinha = await db.team.create({ data: { editionId: atual.id, name: "Cozinha" } });
  const recreacao = await db.team.create({ data: { editionId: atual.id, name: "Recreação" } });
  const ana = await pessoa("Ana Lima Troca");
  const bruno = await pessoa("Bruno Costa Troca");
  const carla = await pessoa("Carla Nunes Troca");
  const davi = await pessoa("Davi Souza Troca");

  expect((await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [ana.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "COORDINATOR",
  }, cookie)).statusCode).toBe(201);
  const semTroca = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [bruno.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "COORDINATOR",
  }, cookie);
  expect(semTroca.statusCode).toBe(409);
  expect(semTroca.json().message).toMatch(/Ana Lima Troca/);
  expect(await db.participation.count({ where: { volunteerId: bruno.id } })).toBe(0);

  const anaId = (await db.participation.findFirstOrThrow({ where: { volunteerId: ana.id } })).id;
  const troca = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [bruno.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "COORDINATOR",
    replacement: { participationId: anaId, participationFunction: "VOLUNTEER" },
  }, cookie);
  expect(troca.statusCode).toBe(201);
  expect(await db.participation.findUnique({ where: { id: anaId } })).toMatchObject({ participationFunction: "VOLUNTEER", active: true });
  const brunoId = (await db.participation.findFirstOrThrow({ where: { volunteerId: bruno.id } })).id;
  expect(await db.participation.findUnique({ where: { id: brunoId } })).toMatchObject({ participationFunction: "COORDINATOR", active: true });

  await expect(db.$transaction(async (tx) => {
    await aplicarEscritas(tx, atual.id, [
      { kind: "replace-function", participationId: brunoId, participationFunction: "VOLUNTEER" },
      { kind: "create", volunteerId: randomUUID(), participationFunction: "COORDINATOR", classroomId: null, teamId: cozinha.id },
    ]);
  })).rejects.toThrow();
  expect(await db.participation.findUnique({ where: { id: brunoId } })).toMatchObject({ participationFunction: "COORDINATOR", active: true });

  const removida = await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [carla.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "COORDINATOR",
    replacement: { participationId: brunoId, participationFunction: null },
  }, cookie);
  expect(removida.statusCode).toBe(201);
  expect(await db.participation.findUnique({ where: { id: brunoId } })).toMatchObject({ participationFunction: "COORDINATOR", active: false });
  const carlaId = (await db.participation.findFirstOrThrow({ where: { volunteerId: carla.id, active: true } })).id;

  expect((await post(`editions/${atual.id}/participations/${brunoId}/activation`, { active: true }, cookie)).json().message).toMatch(/Carla Nunes Troca/);
  expect((await post(`editions/${atual.id}/participations/${brunoId}/activation`, {
    active: true,
    replacement: { participationId: carlaId, participationFunction: "SUPPORT" },
  }, cookie)).statusCode).toBe(200);
  expect(await db.participation.findUnique({ where: { id: brunoId } })).toMatchObject({ participationFunction: "COORDINATOR", active: true });
  expect(await db.participation.findUnique({ where: { id: carlaId } })).toMatchObject({ participationFunction: "SUPPORT", active: true });

  expect((await post(`editions/${atual.id}/distribution`, {
    volunteerIds: [davi.id],
    destination: { kind: "team", id: cozinha.id },
    participationFunction: "VOLUNTEER",
  }, cookie)).statusCode).toBe(201);
  const daviId = (await db.participation.findFirstOrThrow({ where: { volunteerId: davi.id } })).id;
  const mudanca = await patch(`editions/${atual.id}/participations/${daviId}`, {
    participationFunction: "SUPPORT",
    destination: { kind: "team", id: recreacao.id },
  }, cookie);
  expect(mudanca.statusCode).toBe(200);
  expect(mudanca.json().id).toBe(daviId);
  expect(await db.participation.findUnique({ where: { id: daviId } })).toMatchObject({
    id: daviId,
    participationFunction: "SUPPORT",
    teamId: recreacao.id,
    classroomId: null,
    active: true,
  });
  expect((await post(`editions/${atual.id}/participations/${daviId}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  expect(await db.participation.findUnique({ where: { id: daviId } })).toMatchObject({ active: false, participationFunction: "SUPPORT" });

  const organizacao = (await get(`editions/${atual.id}/organization`, cookie)).json();
  expect(organizacao.teams.find((item: { id: string }) => item.id === cozinha.id).coordinator.fullName).toBe("Bruno Costa Troca");
  expect(organizacao.teams.find((item: { id: string }) => item.id === recreacao.id).roster).toEqual([]);
  expect(await db.user.count({ where: { volunteerId: { in: [ana.id, bruno.id, carla.id, davi.id] } } })).toBe(0);
  expect(await db.editionAccess.count({ where: { volunteerId: { in: [ana.id, bruno.id, carla.id, davi.id] } } })).toBe(0);
  const auditoria = await db.auditLog.findMany({ where: { editionId: atual.id, action: { startsWith: "participation." } } });
  expect(auditoria.map((item) => item.action)).toEqual(expect.arrayContaining([
    "participation.distributed",
    "participation.reactivated",
    "participation.deactivated",
    "participation.updated",
  ]));
  expect(JSON.stringify(auditoria)).not.toContain(password);
});

test("o painel do destino salva dez funções, substitui, reativa e recusa lote parcial ou revisão antiga", async () => {
  const sufixo = randomUUID().slice(0, 8);
  const atual = await edicao(2126, `Painel ${sufixo}`);
  const vizinha = await edicao(2127, `Outra ${sufixo}`);
  const responsavel = await conta(`painel-${sufixo}`, atual.id, "COORDINATION");
  const cookie = await entrar(responsavel.username);
  const turma = await sala(atual.id, "6 anos", 6);
  const cozinha = await db.team.create({ data: { editionId: atual.id, name: "Cozinha" } });
  const pessoas = [];
  for (let indice = 0; indice < 10; indice += 1) {
    pessoas.push(await pessoa(`Pessoa ${indice + 1} Painel ${sufixo}`));
  }
  const funcoes = ["COORDINATOR", "SUPPORT", "MONITOR", "VOLUNTEER", "SUPPORT", "MONITOR", "VOLUNTEER", "SUPPORT", "MONITOR", "VOLUNTEER"] as const;
  const vazio = await get(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, cookie);
  expect(vazio.statusCode).toBe(200);
  expect(vazio.json().revision).toBe("vazio");

  const lote = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: pessoas.map((item, indice) => ({ volunteerId: item.id, participationFunction: funcoes[indice] })),
    expectedRevision: "vazio",
  }, cookie);
  expect(lote.statusCode).toBe(200);
  expect(await db.participation.count({ where: { classroomId: turma.id, active: true } })).toBe(10);
  expect(await db.participation.count({ where: { classroomId: turma.id, participationFunction: "COORDINATOR", active: true } })).toBe(1);
  expect(await db.user.count({ where: { volunteerId: { in: pessoas.map((item) => item.id) } } })).toBe(0);

  const revisao = lote.json().revision as string;
  const coordenador = pessoas[0]!;
  const novo = pessoas[1]!;
  const semConfirmacao = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: pessoas.map((item, indice) => ({
      volunteerId: item.id,
      participationFunction: indice === 0 ? "SUPPORT" : indice === 1 ? "COORDINATOR" : funcoes[indice],
    })),
    expectedRevision: revisao,
  }, cookie);
  expect(semConfirmacao.statusCode).toBe(409);
  expect(await db.participation.findFirst({ where: { volunteerId: coordenador.id, classroomId: turma.id } })).toMatchObject({ participationFunction: "COORDINATOR", active: true });

  const participacaoAtual = (await db.participation.findFirstOrThrow({ where: { volunteerId: coordenador.id, classroomId: turma.id } })).id;
  const troca = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: pessoas.map((item, indice) => ({
      volunteerId: item.id,
      participationFunction: indice === 0 ? "SUPPORT" : indice === 1 ? "COORDINATOR" : funcoes[indice],
    })),
    replacement: { participationId: participacaoAtual, participationFunction: "SUPPORT" },
    expectedRevision: revisao,
  }, cookie);
  expect(troca.statusCode).toBe(200);
  expect(await db.participation.findFirst({ where: { volunteerId: novo.id, classroomId: turma.id } })).toMatchObject({ participationFunction: "COORDINATOR", active: true });

  const depoisTroca = troca.json().revision as string;
  const removido = pessoas[9]!;
  const semUltimo = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: pessoas.slice(0, 9).map((item, indice) => ({
      volunteerId: item.id,
      participationFunction: indice === 0 ? "SUPPORT" : indice === 1 ? "COORDINATOR" : funcoes[indice],
    })),
    expectedRevision: depoisTroca,
  }, cookie);
  expect(semUltimo.statusCode).toBe(200);
  const linhaRemovida = await db.participation.findFirstOrThrow({ where: { volunteerId: removido.id, classroomId: turma.id } });
  expect(linhaRemovida.active).toBe(false);

  const reincluido = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: [
      ...pessoas.slice(0, 9).map((item, indice) => ({
        volunteerId: item.id,
        participationFunction: indice === 0 ? "SUPPORT" as const : indice === 1 ? "COORDINATOR" as const : funcoes[indice]!,
      })),
      { volunteerId: removido.id, participationFunction: "MONITOR" },
    ],
    expectedRevision: semUltimo.json().revision,
  }, cookie);
  expect(reincluido.statusCode).toBe(200);
  expect(await db.participation.findUnique({ where: { id: linhaRemovida.id } })).toMatchObject({ id: linhaRemovida.id, active: true, participationFunction: "MONITOR" });

  const equipe = await put(`editions/${atual.id}/destinations/team/${cozinha.id}/roster`, {
    members: [{ volunteerId: pessoas[2]!.id, participationFunction: "VOLUNTEER" }],
    expectedRevision: "vazio",
  }, cookie);
  expect(equipe.statusCode).toBe(200);
  expect(await db.participation.count({ where: { volunteerId: pessoas[2]!.id, active: true } })).toBe(2);

  const antesFalha = await db.participation.count({ where: { classroomId: turma.id, active: true } });
  const falha = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: [
      { volunteerId: pessoas[0]!.id, participationFunction: "VOLUNTEER" },
      { volunteerId: randomUUID(), participationFunction: "MONITOR" },
    ],
    expectedRevision: reincluido.json().revision,
  }, cookie);
  expect(falha.statusCode).toBe(400);
  expect(await db.participation.count({ where: { classroomId: turma.id, active: true } })).toBe(antesFalha);

  const antiga = await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: [{ volunteerId: pessoas[0]!.id, participationFunction: "VOLUNTEER" }],
    expectedRevision: "vazio",
  }, cookie);
  expect(antiga.statusCode).toBe(409);
  expect(antiga.json().message).toMatch(/outra pessoa/);

  const outraTurma = await sala(vizinha.id, "7 anos", 7);
  const vizinho = await conta(`vizinho-painel-${sufixo}`, vizinha.id, "RECREATION", ["editions:read", "editions:edit"]);
  const cookieVizinho = await entrar(vizinho.username);
  expect((await get(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, cookieVizinho)).statusCode).toBe(403);
  expect((await put(`editions/${atual.id}/destinations/classroom/${turma.id}/roster`, {
    members: [{ volunteerId: pessoas[0]!.id, participationFunction: "VOLUNTEER" }],
    expectedRevision: reincluido.json().revision,
  }, cookieVizinho)).statusCode).toBe(403);
  expect(await db.participation.count({ where: { classroomId: outraTurma.id } })).toBe(0);
});
