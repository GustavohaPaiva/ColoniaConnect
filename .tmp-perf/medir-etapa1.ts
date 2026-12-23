import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { createApp } from "../apps/api/src/app.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const atrasoMs = Number(process.env.ATRASO_SQL_MS ?? "0");
const consultas: Array<{ sql: string; duration: number }> = [];
const dbBase = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
dbBase.$on("query", (evento) => {
  consultas.push({ sql: evento.query, duration: evento.duration });
});

const db = atrasoMs > 0
  ? dbBase.$extends({
    query: {
      async $allOperations({ args, query }) {
        await new Promise((resolve) => setTimeout(resolve, atrasoMs));
        return query(args);
      },
    },
  }) as unknown as PrismaClient
  : dbBase;

const porta = Number(process.env.PORTA_MEDICAO ?? "3011");
const app = await createApp(db, "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: porta });

type Amostra = {
  modulo: string;
  metodo: string;
  caminho: string;
  status: number;
  totalMs: number;
  consultas: number;
  bancoMs: number;
  servidorMs: number;
  bytes: number;
};

async function pedir(modulo: string, caminho: string, cookie: string, init: RequestInit = {}): Promise<Amostra> {
  consultas.length = 0;
  const inicio = performance.now();
  const resposta = await fetch(`http://127.0.0.1:${porta}/api/v1${caminho}`, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json", origin: "http://localhost:5173" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(init.headers ?? {}),
    },
  });
  const texto = await resposta.text();
  const totalMs = performance.now() - inicio;
  const bancoMs = consultas.reduce((soma, item) => soma + item.duration, 0);
  return {
    modulo,
    metodo: init.method ?? "GET",
    caminho,
    status: resposta.status,
    totalMs: Math.round(totalMs * 10) / 10,
    consultas: consultas.length,
    bancoMs: Math.round(bancoMs * 10) / 10,
    servidorMs: Math.round((totalMs - bancoMs) * 10) / 10,
    bytes: texto.length,
  };
}

function percentil(valores: number[], p: number) {
  const ordenados = [...valores].sort((a, b) => a - b);
  const indice = Math.min(ordenados.length - 1, Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1));
  return ordenados[indice]!;
}

function resumir(amostras: Amostra[]) {
  const tempos = amostras.map((item) => item.totalMs);
  const consultasN = amostras.map((item) => item.consultas);
  const banco = amostras.map((item) => item.bancoMs);
  return {
    n: amostras.length,
    status: amostras[0]?.status,
    medianaMs: percentil(tempos, 50),
    p95Ms: percentil(tempos, 95),
    minMs: Math.min(...tempos),
    maxMs: Math.max(...tempos),
    consultas: Math.round(consultasN.reduce((a, b) => a + b, 0) / consultasN.length),
    bancoMedianaMs: percentil(banco, 50),
    bytes: amostras[0]?.bytes ?? 0,
  };
}

const login = await fetch(`http://127.0.0.1:${porta}/api/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost:5173" },
  body: JSON.stringify({ username: "auditoria.coord", password: "colonia-auditoria-local" }),
});
const cookie = login.headers.getSetCookie?.().map((item) => item.split(";")[0]).join("; ")
  ?? (login.headers.get("set-cookie") ?? "").split(";")[0];
if (login.status !== 204 || !cookie) {
  console.error("login-falhou", login.status, await login.text());
  process.exit(1);
}

const me = JSON.parse(await (await fetch(`http://127.0.0.1:${porta}/api/v1/auth/me`, { headers: { cookie } })).text()) as {
  editions: Array<{ id: string; year: number }>;
};
const edicaoId = me.editions.find((item) => item.year === 2027)!.id;
const dia = "2027-01-24";
const turmas = await (await fetch(`http://127.0.0.1:${porta}/api/v1/editions/${edicaoId}/classrooms`, { headers: { cookie } })).json() as Array<{ id: string; name: string }>;
const turma = turmas.find((item) => item.name === "6 anos") ?? turmas[0]!;
const chamadas = await (await fetch(`http://127.0.0.1:${porta}/api/v1/editions/${edicaoId}/calls?date=${dia}`, { headers: { cookie } })).json() as { calls: Array<{ id: string; children: Array<{ enrollmentId: string }> }> };
const chamada = chamadas.calls.find((item) => item.id === turma.id) ?? chamadas.calls[0]!;
const criancas = await (await fetch(`http://127.0.0.1:${porta}/api/v1/editions/${edicaoId}/children`, { headers: { cookie } })).json() as Array<{ childId: string }>;
const voluntarios = await (await fetch(`http://127.0.0.1:${porta}/api/v1/volunteers?editionId=${edicaoId}`, { headers: { cookie } })).json() as { items: Array<{ volunteerId: string }> };

const rotas: Array<[string, string]> = [
  ["sessao", "/auth/me"],
  ["notificacoes", "/notifications"],
  ["edicoes", "/editions"],
  ["painel", `/editions/${edicaoId}/activities?date=${dia}`],
  ["painel", `/editions/${edicaoId}/presentation-assignments`],
  ["criancas", `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`],
  ["criancas", `/editions/${edicaoId}/classrooms`],
  ["criancas", `/editions/${edicaoId}/children/${criancas[0]!.childId}`],
  ["turmas", `/editions/${edicaoId}/classrooms`],
  ["turmas", `/editions/${edicaoId}/enrollments`],
  ["chamada", `/editions/${edicaoId}/calls?date=${dia}`],
  ["chamada", `/editions/${edicaoId}/staff?date=${dia}`],
  ["cozinha", `/editions/${edicaoId}/kitchen?date=${dia}`],
  ["ocorrencias", `/editions/${edicaoId}/occurrences`],
  ["ocorrencias", `/editions/${edicaoId}/children`],
  ["cronograma", `/editions/${edicaoId}/activities?date=${dia}`],
  ["tarefas", `/editions/${edicaoId}/tasks`],
  ["tarefas", `/editions/${edicaoId}/task-destinations`],
  ["voluntarios", `/volunteers?editionId=${edicaoId}`],
  ["voluntarios", `/volunteers/${voluntarios.items[0]!.volunteerId}`],
  ["organizacao", `/editions/${edicaoId}/organization`],
  ["distribuicao", `/editions/${edicaoId}/distribution`],
  ["acessos", `/editions/${edicaoId}/access`],
  ["relatorios", `/editions/${edicaoId}/summary?date=${dia}`],
];

const medicoes: Record<string, ReturnType<typeof resumir> & { caminho: string; modulo: string }> = {};
for (const [modulo, caminho] of rotas) {
  await pedir(modulo, caminho, cookie);
  const amostras: Amostra[] = [];
  for (let i = 0; i < 20; i++) amostras.push(await pedir(modulo, caminho, cookie));
  medicoes[`${modulo} ${caminho}`] = { modulo, caminho, ...resumir(amostras) };
}

async function sequencia(modulo: string, caminhos: string[]) {
  const itens = [];
  for (const caminho of caminhos) itens.push(await pedir(modulo, caminho, cookie));
  return {
    http: itens.length,
    consultas: itens.reduce((soma, item) => soma + item.consultas, 0),
    tempoMs: Math.round(itens.reduce((soma, item) => soma + item.totalMs, 0) * 10) / 10,
    itens,
  };
}

const resultado = {
  ambiente: atrasoMs > 0 ? "local-descartavel-latencia-simulada" : "local-descartavel",
  banco: "127.0.0.1:55432/colonia_audit",
  atrasoSqlMs: atrasoMs,
  carga: { children: 180, volunteers: 90, classrooms: 9, days: 6, editionsVisible: 2 },
  medicoes,
  sequenciaCriancasAntes: await sequencia("ui-criancas-antes", [
    "/auth/me",
    "/notifications",
    `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
    `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
    `/editions/${edicaoId}/classrooms`,
  ]),
  sequenciaCriancasDepois: await sequencia("ui-criancas-depois", [
    "/auth/me",
    "/notifications",
    `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
    `/editions/${edicaoId}/classrooms`,
  ]),
  sequenciaPainel: await sequencia("ui-painel", [
    "/auth/me",
    "/notifications",
    `/editions/${edicaoId}/activities?date=${dia}`,
    `/editions/${edicaoId}/presentation-assignments`,
  ]),
  sequenciaTrocaAntes: await sequencia("ui-troca-antes", [
    "/notifications",
    `/editions/${edicaoId}/calls?date=${dia}`,
    `/editions/${edicaoId}/staff?date=${dia}`,
    "/notifications",
  ]),
  sequenciaTrocaDepois: await sequencia("ui-troca-depois", [
    `/editions/${edicaoId}/calls?date=${dia}`,
    `/editions/${edicaoId}/staff?date=${dia}`,
  ]),
};

const saida = process.env.SAIDA_MEDICAO ?? (atrasoMs > 0 ? "./resultado-depois-latencia.json" : "./resultado-depois.json");
writeFileSync(new URL(saida, import.meta.url), JSON.stringify(resultado, null, 2));
console.log(JSON.stringify({
  ambiente: resultado.ambiente,
  authMe: resultado.medicoes["sessao /auth/me"],
  fichaCrianca: Object.values(resultado.medicoes).find((item) => item.caminho.includes("/children/") && !item.caminho.includes("registry")),
  fichaVoluntario: Object.values(resultado.medicoes).find((item) => item.modulo === "voluntarios" && item.caminho.startsWith("/volunteers/")),
  sequenciaCriancasDepois: { http: resultado.sequenciaCriancasDepois.http, consultas: resultado.sequenciaCriancasDepois.consultas },
  sequenciaTrocaDepois: { http: resultado.sequenciaTrocaDepois.http, consultas: resultado.sequenciaTrocaDepois.consultas },
}, null, 2));
await app.close();
await dbBase.$disconnect();
