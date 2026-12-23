import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { createApp } from "../apps/api/src/app.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const consultas: Array<{ sql: string; duration: number }> = [];
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
db.$on("query", (evento) => {
  consultas.push({ sql: evento.query, duration: evento.duration });
});

const app = await createApp(db, "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: 3011 });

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

function cpuMem() {
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  return {
    rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
    heapMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    cpuUserMs: Math.round(cpu.user / 1000),
    cpuSystemMs: Math.round(cpu.system / 1000),
  };
}

async function pedir(modulo: string, caminho: string, cookie: string, init: RequestInit = {}): Promise<Amostra> {
  consultas.length = 0;
  const inicio = performance.now();
  const resposta = await fetch(`http://127.0.0.1:3011/api/v1${caminho}`, {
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

function resumir(amostras: Amostra[]) {
  const tempos = amostras.map((item) => item.totalMs).sort((a, b) => a - b);
  const consultasN = amostras.map((item) => item.consultas);
  const banco = amostras.map((item) => item.bancoMs);
  const meio = Math.floor(tempos.length / 2);
  return {
    n: amostras.length,
    status: amostras[0]?.status,
    medianaMs: tempos[meio],
    minMs: tempos[0],
    maxMs: tempos[tempos.length - 1],
    consultas: Math.round(consultasN.reduce((a, b) => a + b, 0) / consultasN.length),
    bancoMedianaMs: banco.sort((a, b) => a - b)[Math.floor(banco.length / 2)],
    bytes: amostras[0]?.bytes ?? 0,
  };
}

const saude = await pedir("saude", "/health", "");
const loginInicio = performance.now();
const login = await fetch("http://127.0.0.1:3011/api/v1/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost:5173" },
  body: JSON.stringify({ username: "auditoria.coord", password: "colonia-auditoria-local" }),
});
const loginMs = performance.now() - loginInicio;
const cookie = login.headers.getSetCookie?.().map((item) => item.split(";")[0]).join("; ")
  ?? (login.headers.get("set-cookie") ?? "").split(";")[0];
if (login.status !== 204 || !cookie) {
  console.error("login-falhou", login.status, await login.text());
  process.exit(1);
}

const sessao = await pedir("sessao", "/auth/me", cookie);
const edicaoId = JSON.parse(await (await fetch("http://127.0.0.1:3011/api/v1/auth/me", { headers: { cookie } })).text()).editions.find((item: { year: number }) => item.year === 2027).id as string;
const dia = "2027-01-24";
const turmas = await (await fetch(`http://127.0.0.1:3011/api/v1/editions/${edicaoId}/classrooms`, { headers: { cookie } })).json() as Array<{ id: string; name: string }>;
const turma = turmas.find((item) => item.name === "6 anos") ?? turmas[0]!;
const chamadas = await (await fetch(`http://127.0.0.1:3011/api/v1/editions/${edicaoId}/calls?date=${dia}`, { headers: { cookie } })).json() as { calls: Array<{ id: string; children: Array<{ enrollmentId: string }> }> };
const chamada = chamadas.calls.find((item) => item.id === turma.id) ?? chamadas.calls[0]!;
const criancas = await (await fetch(`http://127.0.0.1:3011/api/v1/editions/${edicaoId}/children`, { headers: { cookie } })).json() as Array<{ childId: string }>;
const voluntarios = await (await fetch(`http://127.0.0.1:3011/api/v1/volunteers?editionId=${edicaoId}`, { headers: { cookie } })).json() as { items: Array<{ volunteerId: string }> };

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
  const amostras: Amostra[] = [];
  for (let i = 0; i < 7; i++) amostras.push(await pedir(modulo, caminho, cookie));
  const chave = `${modulo} ${caminho}`;
  medicoes[chave] = { modulo, caminho, ...resumir(amostras.slice(1)) };
}

const marcas = chamada.children.map((item) => ({ enrollmentId: item.enrollmentId, status: "PRESENT" as const }));
const gravacaoUma = await pedir("chamada", `/editions/${edicaoId}/calls/${chamada.id}`, cookie, {
  method: "PUT",
  body: JSON.stringify({ date: dia, marks: marcas.slice(0, 1) }),
});
const gravacaoTurma = await pedir("chamada", `/editions/${edicaoId}/calls/${chamada.id}`, cookie, {
  method: "PUT",
  body: JSON.stringify({ date: dia, marks: marcas }),
});

const memoriaAntes = cpuMem();
const concorrentes = await Promise.all(Array.from({ length: 12 }, () => pedir("concorrencia", "/auth/me", cookie)));
const memoriaDepois = cpuMem();

const sequenciaCriancas = [];
for (const caminho of [
  "/auth/me",
  "/notifications",
  `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
  `/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`,
  `/editions/${edicaoId}/classrooms`,
]) {
  sequenciaCriancas.push(await pedir("ui-criancas", caminho, cookie));
}

const sequenciaPainel = [];
for (const caminho of [
  "/auth/me",
  "/notifications",
  `/editions/${edicaoId}/activities?date=${dia}`,
  `/editions/${edicaoId}/presentation-assignments`,
]) {
  sequenciaPainel.push(await pedir("ui-painel", caminho, cookie));
}

const sequenciaTrocaModulo = [];
for (const caminho of [
  "/notifications",
  `/editions/${edicaoId}/calls?date=${dia}`,
  `/editions/${edicaoId}/staff?date=${dia}`,
  "/notifications",
]) {
  sequenciaTrocaModulo.push(await pedir("ui-troca", caminho, cookie));
}

const resultado = {
  ambiente: "local-descartavel",
  banco: "127.0.0.1:55432/colonia_audit",
  carga: {
    children: 180,
    volunteers: 90,
    classrooms: 9,
    days: 6,
    editionsVisible: 2,
  },
  saude,
  loginMs: Math.round(loginMs * 10) / 10,
  sessao,
  medicoes,
  gravacaoUma,
  gravacaoTurma,
  concorrenciaAuthMe: {
    n: concorrentes.length,
    temposMs: concorrentes.map((item) => item.totalMs),
    maxMs: Math.max(...concorrentes.map((item) => item.totalMs)),
    consultas: concorrentes.map((item) => item.consultas),
  },
  sequenciaCriancas,
  sequenciaPainel,
  sequenciaTrocaModulo,
  memoriaAntes,
  memoriaDepois,
};
writeFileSync(new URL("./resultado-local.json", import.meta.url), JSON.stringify(resultado, null, 2));
console.log(JSON.stringify(resultado, null, 2));
await app.close();
await db.$disconnect();
