import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../apps/api/src/generated/client.ts";
import { exigirBancoLocal } from "./guarda.ts";

const connectionString = exigirBancoLocal();
const consultas: string[] = [];
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 5 }, { schema: "colonia" }),
  log: [{ emit: "event", level: "query" }],
});
db.$on("query", (evento) => consultas.push(evento.query.replace(/\s+/g, " ").slice(0, 160)));

async function contar(nome: string, fn: () => Promise<unknown>) {
  consultas.length = 0;
  await fn();
  console.log(`\n${nome}: ${consultas.length}`);
  for (const consulta of consultas) console.log(`  ${consulta}`);
}

const user = await db.user.findUnique({ where: { username: "auditoria.coord" }, select: { id: true, volunteerId: true } });
const session = await db.session.findFirst({ where: { userId: user!.id } });

await contar("session include", () => db.session.findUnique({
  where: { tokenHash: session?.tokenHash ?? "x" },
  include: { user: { include: { volunteer: { select: { fullName: true } } } } },
}));

await contar("session select nested", () => db.session.findUnique({
  where: { tokenHash: session?.tokenHash ?? "x" },
  select: {
    expiresAt: true,
    user: {
      select: {
        id: true, volunteerId: true, username: true, active: true, mustChangePassword: true, generalCoordination: true,
        volunteer: { select: { fullName: true } },
      },
    },
  },
}));

try {
  await contar("session join strategy", () => (db.session.findUnique as (args: unknown) => Promise<unknown>)({
    where: { tokenHash: session?.tokenHash ?? "x" },
    relationLoadStrategy: "join",
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true, volunteerId: true, username: true, active: true, mustChangePassword: true, generalCoordination: true,
          volunteer: { select: { fullName: true } },
        },
      },
    },
  }));
} catch (erro) {
  console.log("join strategy failed", erro instanceof Error ? erro.message : erro);
}

await contar("raw join session", () => db.$queryRaw`
  SELECT s.expires_at, u.id, u.volunteer_id, u.username, u.active, u.must_change_password, u.general_coordination, v.full_name
  FROM colonia.sessions s
  JOIN colonia.users u ON u.id = s.user_id
  JOIN colonia.volunteers v ON v.id = u.volunteer_id
  WHERE s.token_hash = ${session?.tokenHash ?? "x"}
`);

await contar("access include edition", () => db.editionAccess.findMany({
  where: { volunteerId: user!.volunteerId, active: true },
  include: { edition: true },
}));

await contar("access select edition", () => db.editionAccess.findMany({
  where: { volunteerId: user!.volunteerId, active: true },
  select: {
    kind: true,
    editionId: true,
    edition: { select: { id: true, status: true, name: true, year: true, startDate: true, endDate: true, ageReferenceDate: true } },
  },
}));

await contar("permission include", () => db.editionPermission.findMany({
  where: { volunteerId: user!.volunteerId },
  include: { classrooms: { select: { classroomId: true } }, teams: { select: { teamId: true } } },
}));

await db.$disconnect();
