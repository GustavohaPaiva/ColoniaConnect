import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { createApp } from "../apps/api/src/app.ts";
import { hashPassword } from "../apps/api/src/security.ts";
import { gravarConcessoesDoPapel } from "../apps/api/src/concessoes.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const consultas: string[] = [];
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
db.$on("query", (evento) => consultas.push(evento.query.replace(/\s+/g, " ").slice(0, 160)));

const edicao = await db.edition.findFirstOrThrow({ where: { year: 2027 } });
const turma = await db.classroom.findFirstOrThrow({ where: { editionId: edicao.id, name: "6 anos" } });
const voluntario = await db.volunteer.findFirstOrThrow({ where: { fullName: "Voluntário Fictício 01" } });
const senha = "colonia-auditoria-local";
const passwordHash = await hashPassword(senha);
const existente = await db.user.findUnique({ where: { username: "auditoria.monitor" } });
if (!existente) {
  await db.user.create({
    data: { username: "auditoria.monitor", passwordHash, volunteerId: voluntario.id },
  });
}
await db.editionAccess.upsert({
  where: { editionId_volunteerId: { editionId: edicao.id, volunteerId: voluntario.id } },
  update: { active: true, kind: "OPERATIONAL" },
  create: { editionId: edicao.id, volunteerId: voluntario.id, kind: "OPERATIONAL", active: true },
});
await gravarConcessoesDoPapel(db, edicao.id, voluntario.id, "MONITOR");
void turma;

const app = await createApp(db, "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: 3013 });
const login = await fetch("http://127.0.0.1:3013/api/v1/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost:5173" },
  body: JSON.stringify({ username: "auditoria.monitor", password: senha }),
});
const cookie = login.headers.getSetCookie?.().map((item) => item.split(";")[0]).join("; ")
  ?? (login.headers.get("set-cookie") ?? "").split(";")[0];
consultas.length = 0;
const me = await fetch("http://127.0.0.1:3013/api/v1/auth/me", { headers: { cookie } });
const corpo = await me.json() as { editions: Array<{ role: string; permissions: unknown[] }> };
console.log(JSON.stringify({
  status: me.status,
  consultas: consultas.length,
  sql: consultas,
  role: corpo.editions[0]?.role,
  permissoes: corpo.editions[0]?.permissions.length,
}, null, 2));
await app.close();
await db.$disconnect();
