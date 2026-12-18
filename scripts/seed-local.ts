import { concederAcessoDePapel, gravarConcessoesDoPapel } from "../apps/api/src/concessoes.js";
import { hashPassword } from "../apps/api/src/security.js";
import { connectDatabase } from "../apps/api/src/db.js";

const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("A carga local só aceita localhost.");
  process.exit(1);
}

const db = connectDatabase();
const passwordHash = await hashPassword("colonia-local-2027");
const edition = await db.edition.upsert({
  where: { year_name: { year: 2027, name: "Colônia de Férias" } },
  update: { ageReferenceDate: new Date("2027-01-09T00:00:00.000Z"), status: "ACTIVE" },
  create: {
    year: 2027, name: "Colônia de Férias", status: "ACTIVE",
    startDate: new Date("2027-01-16T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"),
    ageReferenceDate: new Date("2027-01-09T00:00:00.000Z"),
  },
});

async function person(username: string, fullName: string, role: "COORDINATION" | "CLASS_COORDINATOR" | "KITCHEN" | "PURCHASING" | "RECREATION" | "FINANCE", extra: { teamId?: string; classroomId?: string; mustChangePassword?: boolean } = {}) {
  const existing = await db.user.findUnique({ where: { username }, include: { volunteer: true } });
  const user = existing ?? await db.user.create({ data: { username, passwordHash, mustChangePassword: extra.mustChangePassword ?? false, volunteer: { create: { fullName } } }, include: { volunteer: true } });
  await concederAcessoDePapel(db, edition.id, user.volunteerId, role, { classroomId: extra.classroomId, teamId: extra.teamId });
  await gravarConcessoesDoPapel(db, edition.id, user.volunteerId, role);
  return user;
}

// Demonstração local, com os registros que estas contas usam. Não preenche uma edição vazia com um modelo padrão.
const room = await db.classroom.upsert({
  where: { editionId_name: { editionId: edition.id, name: "6 anos" } },
  update: {},
  create: { editionId: edition.id, name: "6 anos", ageGroup: "6", minAge: 6, maxAge: 6, capacity: 20 },
});
const kitchen = await db.team.upsert({ where: { editionId_name: { editionId: edition.id, name: "Cozinha" } }, update: {}, create: { editionId: edition.id, name: "Cozinha" } });
const purchasing = await db.team.upsert({ where: { editionId_name: { editionId: edition.id, name: "Compras" } }, update: {}, create: { editionId: edition.id, name: "Compras" } });
const recreation = await db.team.upsert({ where: { editionId_name: { editionId: edition.id, name: "Recreação" } }, update: {}, create: { editionId: edition.id, name: "Recreação" } });
const coordination = await person("coordenacao", "Coordenação de teste", "COORDINATION");
await person("sala6", "Coordenador dos 6 anos", "CLASS_COORDINATOR", { classroomId: room.id });
await person("cozinha", "Responsável da cozinha", "KITCHEN", { teamId: kitchen.id });
await person("compras", "Responsável de compras", "PURCHASING", { teamId: purchasing.id });
await person("recreacao", "Responsável da recreação", "RECREATION", { teamId: recreation.id });
await person("financeiro", "Responsável financeiro", "FINANCE");
await person("troca.obrigatoria", "Troca obrigatória", "COORDINATION", { mustChangePassword: true });
const monitor = await db.volunteer.upsert({ where: { id: "00000000-0000-4000-8000-000000000061" }, update: {}, create: { id: "00000000-0000-4000-8000-000000000061", fullName: "Monitor sem conta" } });
const monitorNaCozinha = await db.participation.findFirst({
  where: { editionId: edition.id, volunteerId: monitor.id, teamId: kitchen.id, active: true },
});
if (!monitorNaCozinha) {
  await db.participation.create({
    data: { editionId: edition.id, volunteerId: monitor.id, participationFunction: "MONITOR", teamId: kitchen.id, active: true },
  });
}

const child = await db.child.upsert({
  where: { id: "00000000-0000-4000-8000-000000000161" }, update: {},
  create: { id: "00000000-0000-4000-8000-000000000161", fullName: "Lia Ferreira Gomes", birthDate: new Date("2021-01-16T00:00:00.000Z") },
});
await db.enrollment.upsert({
  where: { editionId_childId: { editionId: edition.id, childId: child.id } },
  update: { status: "CONFIRMED", classroomId: room.id },
  create: { editionId: edition.id, childId: child.id, classroomId: room.id, status: "CONFIRMED" },
});
const term = await db.restrictionTerm.upsert({
  where: { scope_label: { scope: "DIETARY", label: "Intolerância à lactose" } },
  update: {},
  create: { label: "Intolerância à lactose", scope: "DIETARY", createdById: coordination.id },
});
const existingRestriction = await db.childRestriction.findFirst({ where: { childId: child.id, termId: term.id, removedAt: null } });
if (!existingRestriction) await db.childRestriction.create({ data: { childId: child.id, termId: term.id, scope: "DIETARY", notes: "Evitar leite e derivados." } });
await db.medication.deleteMany({ where: { childId: child.id, name: "Medicamento de exemplo" } });
await db.medication.create({ data: { childId: child.id, name: "Medicamento de exemplo", dose: "5 ml", period: "Enquanto durar a colônia", schedule: "Após o almoço", instructions: "Orientação informada pelo responsável." } });
console.log("Carga local pronta na edição", edition.id);
await db.$disconnect();
