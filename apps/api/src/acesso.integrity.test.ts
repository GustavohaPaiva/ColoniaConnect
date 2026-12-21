import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { createApp } from "./app.js";
import { connectDatabase } from "./db.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import type { PrismaClient } from "./generated/client.js";
import { hashPassword } from "./security.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const origin = "http://localhost:5173";
const senhaNova = "senha-nova-etapa-4-ok";

let database: EmbeddedPostgres | undefined;
let db: PrismaClient;
let app: Awaited<ReturnType<typeof createApp>>;
let password = "";
let passwordHash = "";
let coordenacaoId = "";
let coordenacaoUsuario = "";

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
  const parent = join(root, ".tmp-acesso-test");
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
  passwordHash = await hashPassword(password);
  db = connectDatabase(databaseUrl);
  app = await createApp(db, origin, { authMax: 500 });
  const user = await db.user.create({
    data: { username: `coord-${randomUUID().slice(0, 8)}`, passwordHash, volunteer: { create: { fullName: "Coordenação Geral" } } },
  });
  coordenacaoId = user.volunteerId;
  coordenacaoUsuario = user.username;
}, 180_000);

afterAll(async () => {
  await app?.close();
  await db?.$disconnect();
  await database?.stop();
}, 30_000);

function post(path: string, payload: object, cookie = "") {
  return app.inject({ method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function put(path: string, payload: object, cookie: string) {
  return app.inject({ method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
}

function get(path: string, cookie = "") {
  return app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
}

async function entrar(username: string, senha = password) {
  const response = await post("auth/login", { username, password: senha });
  expect(response.statusCode).toBe(204);
  return String(response.headers["set-cookie"]).split(";")[0] ?? "";
}

async function edicao(year: number, status: "ACTIVE" | "CLOSED" = "ACTIVE") {
  const criada = await db.edition.create({
    data: {
      year, name: `Acesso ${year} ${randomUUID().slice(0, 6)}`, status,
      startDate: new Date(`${year}-01-06T00:00:00.000Z`),
      endDate: new Date(`${year}-01-20T00:00:00.000Z`),
      ageReferenceDate: new Date(`${year}-01-09T00:00:00.000Z`),
    },
  });
  await db.editionAssignment.create({ data: { editionId: criada.id, volunteerId: coordenacaoId, role: "COORDINATION", active: true } });
  await concederAcessoDePapel(db, criada.id, coordenacaoId, "COORDINATION");
  return criada;
}

async function sala(editionId: string, name: string, minAge: number) {
  return db.classroom.create({ data: { editionId, name, ageGroup: String(minAge), minAge, maxAge: minAge, capacity: 20 } });
}

async function pessoa(fullName: string) {
  return db.volunteer.create({ data: { fullName } });
}

function concessao(permission: string, scope: "own" | "classrooms" | "teams" | "all", classroomIds: string[] = [], teamIds: string[] = []) {
  return { permission, scope, classroomIds, teamIds };
}

async function trocarSenha(username: string, temporaria: string) {
  const cookie = await entrar(username, temporaria);
  const me = await get("auth/me", cookie);
  expect(me.json()).toMatchObject({ mustChangePassword: true, editions: [] });
  expect((await post("auth/password", { currentPassword: temporaria, newPassword: senhaNova }, cookie)).statusCode).toBe(204);
  return entrar(username, senhaNova);
}

test("cria conta, exige a troca inicial e reutiliza a mesma conta em outra edição", async () => {
  const atual = await edicao(2140);
  const outra = await edicao(2141);
  const cookie = await entrar(coordenacaoUsuario);
  const voluntario = await pessoa("Helena Acesso");
  const criado = await post(`editions/${atual.id}/access`, {
    volunteerId: voluntario.id, username: `helena.${randomUUID().slice(0, 6)}`, active: true, grants: [],
  }, cookie);
  expect(criado.statusCode).toBe(201);
  const corpo = criado.json();
  expect(corpo.createdAccount).toBe(true);
  expect(corpo.temporaryPassword).toEqual(expect.any(String));
  expect(await db.editionAssignment.count({ where: { volunteerId: voluntario.id } })).toBe(0);
  const auditoria = JSON.stringify(await db.auditLog.findMany({ where: { targetId: voluntario.id } }));
  expect(auditoria.includes(corpo.temporaryPassword)).toBe(false);
  expect(auditoria.toLowerCase().includes("temporarypassword")).toBe(false);

  const sessao = await trocarSenha(corpo.username, corpo.temporaryPassword);
  const perfil = await get("auth/me", sessao);
  expect(perfil.json().mustChangePassword).toBe(false);
  expect(perfil.json().editions).toEqual([expect.objectContaining({ id: atual.id, role: "OPERATIONAL", permissions: [] })]);
  expect((await get(`editions/${atual.id}/classrooms`, sessao)).statusCode).toBe(403);

  const hashAntes = (await db.user.findFirstOrThrow({ where: { volunteerId: voluntario.id } })).passwordHash;
  const reutilizado = await post(`editions/${outra.id}/access`, {
    volunteerId: voluntario.id, active: true, grants: [concessao("classrooms:read", "all")],
  }, cookie);
  expect(reutilizado.statusCode).toBe(201);
  expect(reutilizado.json().createdAccount).toBe(false);
  expect(reutilizado.json().temporaryPassword).toBeUndefined();
  expect((await db.user.findFirstOrThrow({ where: { volunteerId: voluntario.id } })).passwordHash).toBe(hashAntes);
  expect(await db.user.count({ where: { volunteerId: voluntario.id } })).toBe(1);
  const depois = await get("auth/me", await entrar(corpo.username, senhaNova));
  const ids = depois.json().editions.map((item: { id: string }) => item.id).sort();
  expect(ids).toEqual([atual.id, outra.id].sort());
  const daOutra = depois.json().editions.find((item: { id: string }) => item.id === outra.id);
  expect(daOutra.permissions.map((item: { permission: string }) => item.permission)).toEqual(["classrooms:read"]);
  expect((await get(`editions/${atual.id}/classrooms`, sessao)).statusCode).toBe(403);
  expect((await get(`editions/${outra.id}/classrooms`, sessao)).statusCode).toBe(200);
});

test("voluntário sem participação entra e as permissões não seguem a função antiga", async () => {
  const atual = await edicao(2142);
  const cookie = await entrar(coordenacaoUsuario);
  const salaA = await sala(atual.id, "6 anos", 6);
  const salaB = await sala(atual.id, "10 anos", 10);
  const voluntario = await pessoa("Ivo Sem Turma");
  const criado = await post(`editions/${atual.id}/access`, {
    volunteerId: voluntario.id,
    username: `ivo.${randomUUID().slice(0, 6)}`,
    active: true,
    grants: [concessao("classrooms:read", "all")],
  }, cookie);
  expect(criado.statusCode).toBe(201);
  expect(await db.participation.count({ where: { volunteerId: voluntario.id } })).toBe(0);
  const sessao = await trocarSenha(criado.json().username, criado.json().temporaryPassword);
  const turmas = await get(`editions/${atual.id}/classrooms`, sessao);
  expect(turmas.statusCode).toBe(200);
  expect(turmas.json().map((item: { id: string }) => item.id).sort()).toEqual([salaA.id, salaB.id].sort());

  const monitor = await pessoa("Mara Monitor Antigo");
  const conta = await db.user.create({
    data: { username: `mara.${randomUUID().slice(0, 6)}`, passwordHash, mustChangePassword: false, volunteerId: monitor.id },
  });
  await db.editionAssignment.create({ data: { editionId: atual.id, volunteerId: monitor.id, role: "CLASS_COORDINATOR", classroomId: salaA.id, active: true } });
  await db.editionAccess.create({ data: { editionId: atual.id, volunteerId: monitor.id, kind: "OPERATIONAL", active: true } });
  await db.editionPermission.create({ data: { editionId: atual.id, volunteerId: monitor.id, permission: "classrooms:read", scopeKind: "ALL" } });
  const perfil = await get("auth/me", await entrar(conta.username));
  const permissoes = perfil.json().editions[0].permissions.map((item: { permission: string }) => item.permission);
  expect(permissoes).toEqual(["classrooms:read"]);
  expect((await get(`editions/${atual.id}/children`, await entrar(conta.username))).statusCode).toBe(403);
});

test("abrangência própria usa todas as participações e cada ação tem o seu recorte", async () => {
  const atual = await edicao(2143);
  const cookie = await entrar(coordenacaoUsuario);
  const salaA = await sala(atual.id, "6 anos", 6);
  const salaB = await sala(atual.id, "10 anos", 10);
  const criancaA = await db.child.create({ data: { fullName: "Ana Seis", birthDate: new Date("2137-01-09T00:00:00.000Z") } });
  const criancaB = await db.child.create({ data: { fullName: "Bia Dez", birthDate: new Date("2133-01-09T00:00:00.000Z") } });
  await db.enrollment.create({ data: { editionId: atual.id, childId: criancaA.id, classroomId: salaA.id, status: "CONFIRMED" } });
  await db.enrollment.create({ data: { editionId: atual.id, childId: criancaB.id, classroomId: salaB.id, status: "CONFIRMED" } });
  const voluntario = await pessoa("Caio Duas Turmas");
  await db.participation.create({ data: { editionId: atual.id, volunteerId: voluntario.id, participationFunction: "MONITOR", classroomId: salaA.id } });
  await db.participation.create({ data: { editionId: atual.id, volunteerId: voluntario.id, participationFunction: "VOLUNTEER", classroomId: salaB.id } });
  const criado = await post(`editions/${atual.id}/access`, {
    volunteerId: voluntario.id,
    username: `caio.${randomUUID().slice(0, 6)}`,
    active: true,
    grants: [concessao("classrooms:read", "own"), concessao("children:read", "classrooms", [salaB.id])],
  }, cookie);
  expect(criado.statusCode).toBe(201);
  const sessao = await trocarSenha(criado.json().username, criado.json().temporaryPassword);
  expect((await get(`editions/${atual.id}/classrooms`, sessao)).json().map((item: { name: string }) => item.name).sort()).toEqual(["10 anos", "6 anos"]);
  expect((await get(`editions/${atual.id}/children`, sessao)).json().map((item: { fullName: string }) => item.fullName)).toEqual(["Bia Dez"]);
  expect(await db.editionAssignment.count({ where: { volunteerId: voluntario.id } })).toBe(0);
});

test("revoga na hora sem derrubar a outra edição e o legado segue sem linha de acesso", async () => {
  const atual = await edicao(2144);
  const outra = await edicao(2145);
  const cookie = await entrar(coordenacaoUsuario);
  const salaAtual = await sala(atual.id, "6 anos", 6);
  await sala(outra.id, "8 anos", 8);
  const voluntario = await pessoa("Dora Duas Edições");
  const criado = await post(`editions/${atual.id}/access`, {
    volunteerId: voluntario.id, username: `dora.${randomUUID().slice(0, 6)}`, active: true,
    grants: [concessao("classrooms:read", "all")],
  }, cookie);
  expect((await post(`editions/${outra.id}/access`, {
    volunteerId: voluntario.id, active: true, grants: [concessao("classrooms:read", "all")],
  }, cookie)).statusCode).toBe(201);
  const sessao = await trocarSenha(criado.json().username, criado.json().temporaryPassword);
  const sessoes = await db.session.count({ where: { user: { volunteerId: voluntario.id } } });
  expect((await post(`editions/${atual.id}/access/${voluntario.id}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  expect(await db.session.count({ where: { user: { volunteerId: voluntario.id } } })).toBe(sessoes);
  expect((await get(`editions/${atual.id}/classrooms`, sessao)).statusCode).toBe(403);
  expect((await get(`editions/${outra.id}/classrooms`, sessao)).statusCode).toBe(200);
  const perfil = await get("auth/me", sessao);
  expect(perfil.json().editions.map((item: { id: string }) => item.id)).toEqual([outra.id]);

  const legado = await pessoa("Eva Legado");
  const conta = await db.user.create({
    data: { username: `eva.${randomUUID().slice(0, 6)}`, passwordHash, mustChangePassword: false, volunteerId: legado.id },
  });
  await db.editionAssignment.create({ data: { editionId: atual.id, volunteerId: legado.id, role: "CLASS_COORDINATOR", classroomId: salaAtual.id, active: true } });
  await gravarConcessoesDoPapel(db, atual.id, legado.id, "CLASS_COORDINATOR");
  const perfilLegado = await get("auth/me", await entrar(conta.username));
  expect(perfilLegado.json().editions).toEqual([]);
  const turmas = await get(`editions/${atual.id}/classrooms`, await entrar(conta.username));
  expect(turmas.statusCode).toBe(403);
  expect((await get(`editions/${outra.id}/classrooms`, await entrar(conta.username))).statusCode).toBe(403);
});

test("administração delegada não amplia acesso e a edição encerrada não muda", async () => {
  const atual = await edicao(2146);
  const paralela = await edicao(2147);
  const encerrada = await edicao(2148, "CLOSED");
  const cookie = await entrar(coordenacaoUsuario);
  const salaA = await sala(atual.id, "6 anos", 6);
  await sala(atual.id, "10 anos", 10);
  const delegado = await pessoa("Fábio Delegado");
  const alvo = await pessoa("Gabi Alvo");
  const criado = await post(`editions/${atual.id}/access`, {
    volunteerId: delegado.id,
    username: `fabio.${randomUUID().slice(0, 6)}`,
    active: true,
    grants: [concessao("access:manage", "all"), concessao("classrooms:read", "classrooms", [salaA.id])],
  }, cookie);
  expect(criado.statusCode).toBe(201);
  const gabiCriada = await post(`editions/${atual.id}/access`, {
    volunteerId: alvo.id, username: `gabi.${randomUUID().slice(0, 6)}`, active: true, grants: [],
  }, cookie);
  expect(gabiCriada.statusCode).toBe(201);
  const sessao = await trocarSenha(criado.json().username, criado.json().temporaryPassword);
  expect((await get(`editions/${atual.id}/access`, "")).statusCode).toBe(401);
  expect((await get(`editions/${paralela.id}/access`, sessao)).statusCode).toBe(403);
  expect((await put(`editions/${atual.id}/access/${alvo.id}/permissions`, {
    grants: [concessao("classrooms:read", "all")],
  }, sessao)).json().message).toMatch(/maior que o seu/);
  expect((await put(`editions/${atual.id}/access/${alvo.id}/permissions`, {
    grants: [concessao("editions:edit", "all")],
  }, sessao)).statusCode).toBe(409);
  const permitido = await put(`editions/${atual.id}/access/${alvo.id}/permissions`, {
    grants: [concessao("classrooms:read", "classrooms", [salaA.id])],
  }, sessao);
  expect(permitido.statusCode).toBe(200);
  expect((await put(`editions/${atual.id}/access/${delegado.id}/permissions`, { grants: [] }, sessao)).statusCode).toBe(403);
  const segunda = await pessoa("Helena Coordenação Dois");
  await db.user.create({ data: { username: `helena.coord.${randomUUID().slice(0, 6)}`, passwordHash, volunteerId: segunda.id } });
  await db.editionAccess.create({ data: { editionId: atual.id, volunteerId: segunda.id, kind: "COORDINATION", active: true } });
  expect((await put(`editions/${atual.id}/access/${segunda.id}/permissions`, { grants: [] }, cookie)).json().message).toMatch(/somente leitura/);
  expect((await post(`editions/${atual.id}/access/${segunda.id}/activation`, { active: false }, sessao)).statusCode).toBe(403);
  expect((await post(`editions/${encerrada.id}/access`, {
    volunteerId: alvo.id, active: true, grants: [],
  }, cookie)).json().message).toMatch(/encerrada/);
  const gabi = await trocarSenha(gabiCriada.json().username, gabiCriada.json().temporaryPassword);
  expect((await get(`editions/${atual.id}/classrooms`, gabi)).json().map((item: { id: string }) => item.id)).toEqual([salaA.id]);
  expect((await get(`editions/${paralela.id}/classrooms`, gabi)).statusCode).toBe(403);
});

test("a cópia de permissões fica em rascunho, respeita o teto e isola a edição", async () => {
  const atual = await edicao(2149);
  const outra = await edicao(2150);
  const cookie = await entrar(coordenacaoUsuario);
  const salaA = await sala(atual.id, "6 anos", 6);
  const salaB = await sala(atual.id, "10 anos", 10);
  const modelo = await pessoa("Iara Modelo");
  const alvo = await pessoa("João Alvo");
  const coordenacao = await pessoa("Lia Coordenação Cópia");
  await db.participation.create({ data: { editionId: atual.id, volunteerId: modelo.id, participationFunction: "MONITOR", classroomId: salaA.id } });
  await db.participation.create({ data: { editionId: atual.id, volunteerId: alvo.id, participationFunction: "VOLUNTEER", classroomId: salaB.id } });
  expect((await post(`editions/${atual.id}/access`, {
    volunteerId: modelo.id, username: `iara.${randomUUID().slice(0, 6)}`, active: true,
    grants: [concessao("classrooms:read", "classrooms", [salaA.id]), concessao("children:read", "classrooms", [salaA.id]), concessao("finance:read", "all")],
  }, cookie)).statusCode).toBe(201);
  await db.user.create({ data: { username: `lia.coord.${randomUUID().slice(0, 6)}`, passwordHash, volunteerId: coordenacao.id } });
  await db.editionAccess.create({ data: { editionId: atual.id, volunteerId: coordenacao.id, kind: "COORDINATION", active: true } });

  const previa = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: alvo.id,
  }, cookie);
  expect(previa.statusCode).toBe(200);
  expect(previa.json().grants).toEqual(expect.arrayContaining([
    concessao("classrooms:read", "classrooms", [salaA.id]),
    concessao("children:read", "classrooms", [salaA.id]),
    concessao("finance:read", "all"),
  ]));
  expect(JSON.stringify(previa.json())).not.toMatch(/temporaryPassword|passwordHash/);
  expect(await db.editionPermission.count({ where: { volunteerId: alvo.id } })).toBe(0);

  const daCoordenacao = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: coordenacao.id, targetVolunteerId: alvo.id,
  }, cookie);
  expect(daCoordenacao.statusCode).toBe(200);
  expect(daCoordenacao.json().grants).toEqual([]);
  expect(daCoordenacao.json().omitted[0].reason).toMatch(/coordenação geral/);

  const delegado = await pessoa("Caio Delegado Cópia");
  const criadoDelegado = await post(`editions/${atual.id}/access`, {
    volunteerId: delegado.id, username: `caio.copia.${randomUUID().slice(0, 6)}`, active: true,
    grants: [concessao("access:manage", "all"), concessao("classrooms:read", "classrooms", [salaA.id])],
  }, cookie);
  const sessao = await trocarSenha(criadoDelegado.json().username, criadoDelegado.json().temporaryPassword);
  const limitada = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: alvo.id,
  }, sessao);
  expect(limitada.statusCode).toBe(200);
  expect(limitada.json().grants.map((item: { permission: string }) => item.permission)).toEqual(["classrooms:read"]);
  expect(limitada.json().omitted.map((item: { permission: string }) => item.permission).sort()).toEqual(["children:read", "finance:read"]);
  expect((await post(`editions/${outra.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: alvo.id,
  }, sessao)).statusCode).toBe(403);

  const criadoAlvo = await post(`editions/${atual.id}/access`, {
    volunteerId: alvo.id, username: `joao.${randomUUID().slice(0, 6)}`, active: true,
    grants: limitada.json().grants,
  }, cookie);
  expect(criadoAlvo.statusCode).toBe(201);
  expect((await put(`editions/${atual.id}/access/${alvo.id}/permissions`, {
    grants: [concessao("classrooms:read", "classrooms", [salaA.id])],
  }, cookie)).statusCode).toBe(200);

  const semTurma = await pessoa("Nina Sem Turma");
  const propria = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: semTurma.id,
  }, cookie);
  expect(propria.statusCode).toBe(200);
  const origemPropria = await put(`editions/${atual.id}/access/${modelo.id}/permissions`, {
    grants: [concessao("classrooms:read", "own")],
  }, cookie);
  expect(origemPropria.statusCode).toBe(200);
  const copiaPropria = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: alvo.id,
  }, cookie);
  expect(copiaPropria.json().grants).toEqual([concessao("classrooms:read", "own")]);
  const copiaSemTurma = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: semTurma.id,
  }, cookie);
  expect(copiaSemTurma.json().grants).toEqual([]);
  expect(copiaSemTurma.json().omitted[0].reason).toMatch(/turma própria/);
  expect((await post(`editions/${atual.id}/access/${modelo.id}/activation`, { active: false }, cookie)).statusCode).toBe(200);
  const origemInativa = await post(`editions/${atual.id}/access/copy-preview`, {
    sourceVolunteerId: modelo.id, targetVolunteerId: alvo.id,
  }, cookie);
  expect(origemInativa.statusCode).toBe(200);
  expect(origemInativa.json().grants).toEqual([]);
  expect(origemInativa.json().omitted[0].reason).toMatch(/ainda não tem acesso/);
});
