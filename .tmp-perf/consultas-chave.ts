import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { createApp } from "../apps/api/src/app.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const consultas: string[] = [];
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
db.$on("query", (evento) => consultas.push(evento.query.replace(/\s+/g, " ").slice(0, 180)));

const app = await createApp(db, "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: 3012 });

const login = await fetch("http://127.0.0.1:3012/api/v1/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost:5173" },
  body: JSON.stringify({ username: "auditoria.coord", password: "colonia-auditoria-local" }),
});
const cookie = login.headers.getSetCookie?.().map((item) => item.split(";")[0]).join("; ")
  ?? (login.headers.get("set-cookie") ?? "").split(";")[0];

async function capturar(caminho: string) {
  consultas.length = 0;
  const resposta = await fetch(`http://127.0.0.1:3012/api/v1${caminho}`, { headers: { cookie } });
  await resposta.text();
  return { caminho, status: resposta.status, consultas: [...consultas] };
}

const me = JSON.parse(await (await fetch("http://127.0.0.1:3012/api/v1/auth/me", { headers: { cookie } })).text()) as {
  editions: Array<{ id: string; year: number }>;
};
const edicaoId = me.editions.find((item) => item.year === 2027)!.id;
const resultado = {
  authMe: await capturar("/auth/me"),
  kitchen: await capturar(`/editions/${edicaoId}/kitchen?date=2027-01-24`),
  crianca: await capturar(`/editions/${edicaoId}/children/registry?limit=25&sort=name_asc`),
};
writeFileSync(new URL("./consultas-chave.json", import.meta.url), JSON.stringify(resultado, null, 2));
console.log(JSON.stringify({
  authMe: resultado.authMe.consultas.length,
  kitchen: resultado.kitchen.consultas.length,
  registry: resultado.crianca.consultas.length,
  authMeSql: resultado.authMe.consultas,
}, null, 2));
await app.close();
await db.$disconnect();
