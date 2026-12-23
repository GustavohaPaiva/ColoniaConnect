import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { createApp } from "../apps/api/src/app.ts";
import { bancoReal } from "../apps/api/src/banco-real.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const atrasoMs = Number(process.env.ATRASO_SQL_MS ?? "180");
const consultas: Array<{ sql: string; duration: number }> = [];
const dbBase = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
dbBase.$on("query", (evento) => {
  consultas.push({ sql: evento.query, duration: evento.duration });
});

const db = dbBase.$extends({
  query: {
    async $allOperations({ args, query }) {
      await new Promise((resolve) => setTimeout(resolve, atrasoMs));
      return query(args);
    },
  },
}) as unknown as PrismaClient;

if (!bancoReal(db)) {
  console.error("cliente-estendido-sem-banco-real");
  process.exit(1);
}

const porta = 3015;
const app = await createApp(db, "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: porta });

type Amostra = { caminho: string; status: number; totalMs: number; consultas: number };

async function pedir(caminho: string, cookie: string): Promise<Amostra> {
  consultas.length = 0;
  const inicio = performance.now();
  const resposta = await fetch(`http://127.0.0.1:${porta}/api/v1${caminho}`, { headers: { cookie } });
  await resposta.text();
  return {
    caminho,
    status: resposta.status,
    totalMs: Math.round((performance.now() - inicio) * 10) / 10,
    consultas: consultas.length,
  };
}

function percentil(valores: number[], p: number) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const indice = Math.min(ordenados.length - 1, Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1));
  return ordenados[indice]!;
}

async function loginComo(username: string) {
  const login = await fetch(`http://127.0.0.1:${porta}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:5173" },
    body: JSON.stringify({ username, password: "colonia-auditoria-local" }),
  });
  const cookie = login.headers.getSetCookie?.().map((item) => item.split(";")[0]).join("; ")
    ?? (login.headers.get("set-cookie") ?? "").split(";")[0];
  if (login.status !== 204 || !cookie) {
    throw new Error(`login-falhou ${username} ${login.status}`);
  }
  return cookie;
}

const cookie = await loginComo("auditoria.coord");
const me = JSON.parse(await (await fetch(`http://127.0.0.1:${porta}/api/v1/auth/me`, { headers: { cookie } })).text()) as {
  editions: Array<{ id: string; year: number }>;
};
const edicaoId = me.editions.find((item) => item.year === 2027)!.id;
const dia = "2027-01-24";
const criancas = await (await fetch(`http://127.0.0.1:${porta}/api/v1/editions/${edicaoId}/children`, { headers: { cookie } })).json() as Array<{ childId: string }>;
const voluntarios = await (await fetch(`http://127.0.0.1:${porta}/api/v1/volunteers?editionId=${edicaoId}`, { headers: { cookie } })).json() as { items: Array<{ volunteerId: string }> };

const rotas = [
  "/auth/me",
  "/notifications",
  `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
  `/editions/${edicaoId}/children/${criancas[0]!.childId}`,
  `/editions/${edicaoId}/kitchen?date=${dia}`,
  `/volunteers/${voluntarios.items[0]!.volunteerId}`,
];

const medicoes: Record<string, { n: number; status: number; medianaMs: number; p95Ms: number; consultas: number }> = {};
for (const caminho of rotas) {
  await pedir(caminho, cookie);
  const amostras: Amostra[] = [];
  for (let i = 0; i < 6; i++) amostras.push(await pedir(caminho, cookie));
  medicoes[caminho] = {
    n: amostras.length,
    status: amostras[0]!.status,
    medianaMs: percentil(amostras.map((item) => item.totalMs), 50),
    p95Ms: percentil(amostras.map((item) => item.totalMs), 95),
    consultas: amostras[0]!.consultas,
  };
}

let operacional: { status: number; consultas: number; sql: string[] } | null = null;
try {
  const cookieOp = await loginComo("auditoria.monitor");
  consultas.length = 0;
  const resposta = await fetch(`http://127.0.0.1:${porta}/api/v1/auth/me`, { headers: { cookie: cookieOp } });
  await resposta.text();
  operacional = { status: resposta.status, consultas: consultas.length, sql: consultas.map((item) => item.sql.replace(/\s+/g, " ").slice(0, 140)) };
} catch (erro) {
  operacional = { status: 0, consultas: 0, sql: [String(erro)] };
}

const resultado = {
  ambiente: "local-descartavel-latencia-simulada",
  banco: "127.0.0.1:55432/colonia_audit",
  atrasoSqlMs: atrasoMs,
  aviso: "Cada operação Prisma esperou o atraso informado antes de ir ao Postgres local. Não é medição de produção.",
  medicoes,
  operacional,
};
writeFileSync(new URL("./resultado-depois-latencia.json", import.meta.url), JSON.stringify(resultado, null, 2));
console.log(JSON.stringify(resultado, null, 2));
await app.close();
await dbBase.$disconnect();
