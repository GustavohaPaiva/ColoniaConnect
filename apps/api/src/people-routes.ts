import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  ageOn, assignClassroomForAge, assistSchema, childAddressSchema, childInputSchema, childPreviewSchema, childRegistryQuerySchema, classroomFilter, duplicateReasons,
  hasGrant, isoDate, medicationSchema, neuroInputSchema, normalizeName, personNameSchema, restrictionInputSchema,
  termSchema, volunteerSchema,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess } from "./access.js";
import { destinoVisivel, rosterDaEdicao } from "./atuacao.js";
import { allows, classroomsOf } from "./alcance.js";
import { resolverAcessos } from "./acesso-edicao.js";
import { listChildRegistry } from "./child-registry.js";
import { confirmChildEnrollment, deleteChild, editionClassrooms } from "./enrollment-flow.js";
import { ehCoordenacaoAtiva } from "./concessoes.js";
import { hashPassword, temporaryPassword } from "./security.js";
import { HttpError, phoneDigits, readInput } from "./http.js";

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

type ChildProfile = {
  address?: { street: string | null; neighborhood: string | null; number: string | null };
  neuro?: { neuroatypical: boolean; neuroCondition: string | null; neuroNotes: string | null };
};

function profileData(profile: ChildProfile, mode: "create" | "update") {
  const data: {
    street?: string | null;
    neighborhood?: string | null;
    streetNumber?: string | null;
    neuroatypical?: boolean | null;
    neuroCondition?: string | null;
    neuroNotes?: string | null;
  } = {};
  const address = profile.address;
  if (mode === "create") {
    data.street = address?.street ?? null;
    data.neighborhood = address?.neighborhood ?? null;
    data.streetNumber = address?.number ?? null;
    data.neuroatypical = profile.neuro?.neuroatypical ?? null;
    data.neuroCondition = profile.neuro?.neuroCondition ?? null;
    data.neuroNotes = profile.neuro?.neuroNotes ?? null;
    return data;
  }
  if (address?.street) data.street = address.street;
  if (address?.neighborhood) data.neighborhood = address.neighborhood;
  if (address?.number) data.streetNumber = address.number;
  if (profile.neuro) {
    data.neuroatypical = profile.neuro.neuroatypical;
    data.neuroCondition = profile.neuro.neuroCondition;
    data.neuroNotes = profile.neuro.neuroNotes;
  }
  return data;
}

async function linkGuardian(tx: Tx, childId: string, guardian: { fullName: string; relationship: string; phone: string; secondaryPhone?: string | null }) {
  const name = normalizeName(guardian.fullName);
  const secondaryPhone = guardian.secondaryPhone || null;
  const links = await tx.childGuardian.findMany({ where: { childId }, include: { guardian: { select: { id: true, fullName: true, phone: true } } } });
  const linked = links.find((link) => link.guardian.phone === guardian.phone && normalizeName(link.guardian.fullName) === name);
  if (linked) {
    if (secondaryPhone) await tx.guardian.update({ where: { id: linked.guardian.id }, data: { secondaryPhone } });
    return;
  }
  const candidates = await tx.guardian.findMany({ where: { phone: guardian.phone }, select: { id: true, fullName: true } });
  const reusable = candidates.find((item) => normalizeName(item.fullName) === name);
  const guardianId = reusable?.id ?? (await tx.guardian.create({ data: { fullName: guardian.fullName, phone: guardian.phone, secondaryPhone } })).id;
  if (reusable && secondaryPhone) await tx.guardian.update({ where: { id: reusable.id }, data: { secondaryPhone } });
  await tx.childGuardian.create({ data: { childId, guardianId, relationship: guardian.relationship } });
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

type Access = ReturnType<typeof createAccess>;
const editionParams = z.object({ editionId: z.uuid() });
const childParams = z.object({ editionId: z.uuid(), childId: z.uuid() });

async function enrollmentFor(db: PrismaClient, editionId: string, childId: string, classroomId: string | null) {
  return db.enrollment.findFirst({
    where: { editionId, childId, ...(classroomId ? { classroomId } : {}) },
    include: { classroom: { select: { id: true, name: true, minAge: true, maxAge: true } } },
  });
}

type AlcanceOcorrencias = "all" | string[] | null;

async function alcancesDeOcorrencias(db: PrismaClient, volunteerId: string, editionIds: readonly string[]) {
  const mapa = new Map<string, AlcanceOcorrencias>();
  const acessos = await resolverAcessos(db, volunteerId, editionIds);
  for (const editionId of editionIds) {
    const entrada = acessos.get(editionId) ?? null;
    if (!entrada || !hasGrant(entrada.grants, "occurrences:read")) {
      mapa.set(editionId, null);
      continue;
    }
    mapa.set(editionId, classroomFilter(entrada.grants, "occurrences:read", {
      classroomId: entrada.classroomId,
      teamId: entrada.teamId,
      classroomIds: entrada.classroomIds,
      teamIds: entrada.teamIds,
    }));
  }
  return mapa;
}

function ocorrenciaVisivel(alcance: AlcanceOcorrencias, classroomId: string | null) {
  if (alcance == null) return false;
  if (alcance === "all") return true;
  return Boolean(classroomId && alcance.includes(classroomId));
}

export function registerPeople(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/accounts", async (request, reply) => {
    if (!await access.requireAnywhere(request, reply, "accounts:reset")) return;
    const users = await db.user.findMany({
      orderBy: { username: "asc" },
      select: {
        id: true, username: true, active: true, mustChangePassword: true,
        volunteer: { select: { id: true, fullName: true, assignments: {
          where: { active: true }, select: { role: true, edition: { select: { name: true, year: true } } },
        } } },
      },
    });
    return users.map((user) => ({
      id: user.id, username: user.username, active: user.active, mustChangePassword: user.mustChangePassword,
      name: user.volunteer.fullName, volunteerId: user.volunteer.id,
      assignments: user.volunteer.assignments.map((item) => ({ role: item.role, edition: `${item.edition.name} ${item.edition.year}` })),
    }));
  });

  app.post("/api/v1/accounts/:userId/reset", async (request, reply) => {
    const actor = await access.requireAnywhere(request, reply, "accounts:reset");
    if (!actor) return;
    const { userId } = readInput(z.object({ userId: z.uuid() }), request.params);
    if (await protegeCoordenacao(db, actor.volunteerId, userId)) throw new HttpError(403, "A coordenação geral não é alterada por este acesso.");
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const updated = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM colonia.users WHERE id = ${userId}::uuid AND active FOR UPDATE`;
      if (!rows.length) return false;
      await tx.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: true } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "password.reset.by_coordination", targetId: userId } });
      return true;
    });
    if (!updated) return reply.code(409).send({ message: "A conta não está ativa." });
    const user = await db.user.findUnique({ where: { id: userId }, select: { username: true, volunteer: { select: { fullName: true } } } });
    return { username: user?.username, name: user?.volunteer.fullName, temporaryPassword: password };
  });

  app.post("/api/v1/accounts/:userId/active", async (request, reply) => {
    const actor = await access.requireAnywhere(request, reply, "accounts:activate");
    if (!actor) return;
    const { userId } = readInput(z.object({ userId: z.uuid() }), request.params);
    if (await protegeCoordenacao(db, actor.volunteerId, userId)) throw new HttpError(403, "A coordenação geral não é alterada por este acesso.");
    const { active } = readInput(z.object({ active: z.boolean() }).strict(), request.body);
    const result = await db.user.updateMany({ where: { id: userId }, data: { active } });
    if (!result.count) return reply.code(404).send({ message: "Conta não encontrada." });
    if (!active) await db.session.deleteMany({ where: { userId } });
    await db.auditLog.create({ data: { actorId: actor.userId, action: active ? "account.activated" : "account.deactivated", targetId: userId } });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/volunteers", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "staff:read", false);
    if (!scope) return;
    const seeAccounts = allows(scope, "accounts:reset") || allows(scope, "accounts:activate");
    const rows = (await rosterDaEdicao(db, editionId)).filter((row) => destinoVisivel(scope, "staff:read", row));
    return rows.map((row) => ({
      volunteerId: row.volunteerId, name: row.name, phone: row.phone, role: row.role,
      teamId: row.teamId, teamName: row.teamName, classroomId: row.classroomId, classroomName: row.classroomName,
      account: seeAccounts && row.account ? row.account : row.account ? { active: row.account.active } : null,
    }));
  });

  app.post("/api/v1/editions/:editionId/volunteers", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "people:write", true);
    if (!scope) return;
    const input = readInput(volunteerSchema, request.body);
    const phone = phoneDigits(input.phone);
    const created = await db.$transaction(async (tx) => {
      const volunteer = await tx.volunteer.create({ data: { fullName: input.fullName, phone } });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId, action: "volunteer.created", targetId: volunteer.id } });
      return volunteer.id;
    });
    return reply.code(201).send({ volunteerId: created });
  });

  // Lista só as matrículas desta edição. Ocorrências depende de enrollmentId, status e fullName.
  app.get("/api/v1/editions/:editionId/children", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:read", false);
    if (!scope) return;
    const ids = classroomsOf(scope, "children:read");
    if (ids !== "all" && ids.length === 0) return reply.code(403).send({ message: "Acesso indisponível." });
    const rows = await db.enrollment.findMany({
      where: { editionId, ...(ids === "all" ? {} : { classroomId: { in: ids } }) },
      orderBy: [{ classroom: { name: "asc" } }, { child: { fullName: "asc" } }],
      take: 500,
      select: { id: true, status: true, registeredAt: true, child: { select: { id: true, fullName: true, birthDate: true } }, classroom: { select: { id: true, name: true } } },
    });
    return rows.map((row) => ({
      enrollmentId: row.id, status: row.status, registeredAt: row.registeredAt, childId: row.child.id,
      fullName: row.child.fullName, birthDate: isoDate(row.child.birthDate),
      age: ageOn(isoDate(row.child.birthDate), isoDate(scope.edition.ageReferenceDate)),
      classroom: row.classroom,
    }));
  });

  app.post("/api/v1/editions/:editionId/children/preview", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:registry", false);
    if (!scope) return;
    const input = readInput(childPreviewSchema, request.body);
    const birthDate = new Date(`${input.birthDate}T00:00:00.000Z`);
    const previewSelect = { id: true, fullName: true, birthDate: true, guardians: { select: { guardian: { select: { fullName: true } } } } } as const;
    const exact = await db.child.findMany({
      where: { birthDate, fullName: { equals: input.fullName, mode: "insensitive" } },
      take: 10,
      select: previewSelect,
    });
    const related = await db.child.findMany({
      where: {
        ...(exact.length ? { id: { notIn: exact.map((child) => child.id) } } : {}),
        OR: [{ birthDate }, { fullName: { contains: input.fullName.split(/\s+/)[0] ?? input.fullName, mode: "insensitive" } }],
      },
      take: 30,
      select: previewSelect,
    });
    const candidates = [...exact, ...related];
    const matches = candidates.flatMap((child) => {
      const reasons = duplicateReasons(input, { ...child, birthDate: isoDate(child.birthDate), guardianNames: child.guardians.map((item) => item.guardian.fullName) });
      return reasons.length ? [{ id: child.id, fullName: child.fullName, birthDate: isoDate(child.birthDate), reasons }] : [];
    });
    return { matches };
  });

  app.post("/api/v1/editions/:editionId/children", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:create", true);
    if (!scope) return;
    const input = readInput(childInputSchema, request.body);
    const age = ageOn(input.birthDate, isoDate(scope.edition.ageReferenceDate));
    const ids = classroomsOf(scope, "children:create");
    const placed = assignClassroomForAge(await editionClassrooms(db, editionId), age, ids);
    if (!placed.ok) throw new HttpError(409, placed.message);
    const classroom = placed.classroom;
    try {
      const childId = await db.$transaction(async (tx) => {
        const current = input.existingChildId ? await tx.child.findUnique({ where: { id: input.existingChildId } }) : null;
        if (input.existingChildId && !current) throw new HttpError(404, "Criança não encontrada.");
        if (current && isoDate(current.birthDate) !== input.birthDate) throw new HttpError(409, "A data de nascimento não confere com o cadastro existente.");
        const child = current
          ? await tx.child.update({ where: { id: current.id }, data: profileData(input, "update") })
          : await tx.child.create({
            data: {
              fullName: input.fullName, birthDate: new Date(`${input.birthDate}T00:00:00.000Z`),
              ...profileData(input, "create"),
            },
          });
        if (await tx.enrollment.findUnique({ where: { editionId_childId: { editionId, childId: child.id } }, select: { id: true } })) {
          throw new HttpError(409, "Esta criança já está matriculada nesta edição.");
        }
        await linkGuardian(tx, child.id, input.guardian);
        await tx.enrollment.create({ data: { editionId, childId: child.id, classroomId: classroom.id, status: "WAITLISTED" } });
        await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId, action: "child.enrolled", targetId: child.id } });
        return child.id;
      });
      return reply.code(201).send({ childId });
    } catch (error) {
      if (isUniqueViolation(error)) throw new HttpError(409, "Esta criança já está matriculada nesta edição.");
      throw error;
    }
  });

  app.get("/api/v1/editions/:editionId/children/registry", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:registry", false);
    if (!scope) return;
    const query = readInput(childRegistryQuerySchema, request.query);
    return listChildRegistry(db, editionId, isoDate(scope.edition.ageReferenceDate), query);
  });

  app.get("/api/v1/editions/:editionId/children/:childId", async (request, reply) => {
    const { editionId, childId } = readInput(childParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:read", false);
    if (!scope) return;
    const ids = classroomsOf(scope, "children:read");
    const registro = allows(scope, "children:registry");
    if (!registro) {
      if (ids !== "all" && ids.length === 0) return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
      const enrollment = await enrollmentFor(db, editionId, childId, null);
      const classroomId = enrollment?.classroom?.id ?? null;
      if (!enrollment || (ids !== "all" && (!classroomId || !ids.includes(classroomId)))) {
        return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
      }
    }
    const child = await db.child.findUnique({
      where: { id: childId },
      include: {
        guardians: { include: { guardian: true } },
        medications: { where: { removedAt: null }, orderBy: { createdAt: "asc" } },
        restrictions: { where: { removedAt: null }, include: { term: { select: { id: true, label: true } } } },
        enrollments: { include: { edition: { select: { id: true, name: true, year: true } }, classroom: { select: { id: true, name: true } }, attendance: true }, orderBy: { edition: { year: "asc" } } },
      },
    });
    if (!child) return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
    const historico = child.enrollments.filter((item) => registro || item.edition.id === editionId);
    const alcances = await alcancesDeOcorrencias(db, scope.actor.volunteerId, historico.map((item) => item.edition.id));
    const matriculasVisiveis = historico.filter((item) => ocorrenciaVisivel(alcances.get(item.edition.id) ?? null, item.classroom?.id ?? null)).map((item) => item.id);
    const ocorrenciasVisiveis = matriculasVisiveis.length
      ? await db.occurrence.findMany({
        where: { enrollmentId: { in: matriculasVisiveis } },
        orderBy: { createdAt: "desc" },
        select: { id: true, enrollmentId: true, type: true, level: true, status: true, alertCoordination: true, createdAt: true, description: true, author: { select: { volunteer: { select: { fullName: true } } } } },
      })
      : [];
    const ocorrenciasPorMatricula = new Map<string, typeof ocorrenciasVisiveis>();
    for (const occurrence of ocorrenciasVisiveis) {
      const lista = ocorrenciasPorMatricula.get(occurrence.enrollmentId) ?? [];
      lista.push(occurrence);
      ocorrenciasPorMatricula.set(occurrence.enrollmentId, lista);
    }
    return {
      id: child.id, fullName: child.fullName, birthDate: isoDate(child.birthDate),
      age: ageOn(isoDate(child.birthDate), isoDate(scope.edition.ageReferenceDate)),
      address: { street: child.street, neighborhood: child.neighborhood, number: child.streetNumber },
      neuroatypical: child.neuroatypical,
      neuroCondition: child.neuroCondition,
      neuroNotes: child.neuroNotes,
      guardians: child.guardians.map((item) => ({
        id: item.guardian.id, fullName: item.guardian.fullName, relationship: item.relationship,
        phone: item.guardian.phone, secondaryPhone: item.guardian.secondaryPhone,
      })),
      medications: child.medications, restrictions: child.restrictions.map((item) => ({ ...item, label: item.term?.label ?? item.correctedText ?? item.originalText })),
      history: historico.map((item) => {
        const ocorrencias = (ocorrenciasPorMatricula.get(item.id) ?? []).map((occurrence) => ({
            id: occurrence.id,
            type: occurrence.type,
            level: occurrence.level,
            status: occurrence.status,
            alertCoordination: occurrence.alertCoordination,
            createdAt: occurrence.createdAt,
            description: occurrence.description,
            author: occurrence.author.volunteer.fullName,
          }));
        return {
          enrollmentId: item.id,
          edition: item.edition,
          classroomId: item.classroom?.id ?? null,
          classroom: item.classroom?.name ?? null,
          status: item.status,
          attendance: item.attendance.filter((mark) => mark.status === "PRESENT").length,
          occurrences: ocorrencias,
        };
      }),
    };
  });

  app.put("/api/v1/editions/:editionId/children/:childId/care", async (request, reply) => {
    const { editionId, childId } = readInput(childParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "children:edit", true);
    if (!scope) return;
    const body = readInput(z.object({
      fullName: personNameSchema.optional(),
      address: childAddressSchema.optional(),
      neuro: neuroInputSchema.optional(),
      guardian: z.object({
        id: z.uuid().optional(),
        fullName: personNameSchema,
        relationship: z.string().trim().min(2).max(40),
        phone: z.string(),
        secondaryPhone: z.string().nullish(),
      }).optional(),
      medications: z.array(medicationSchema).max(20).optional(),
      restrictions: z.array(restrictionInputSchema).max(30).optional(),
    }).strict(), request.body);
    const ids = classroomsOf(scope, "children:edit");
    if (ids !== "all") {
      const enrollment = await enrollmentFor(db, editionId, childId, null);
      const classroomId = enrollment?.classroom?.id ?? null;
      if (!enrollment || !classroomId || !ids.includes(classroomId)) {
        return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
      }
    } else if (!await db.child.findUnique({ where: { id: childId }, select: { id: true } })) {
      return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
    }
    const secondaryPhone = body.guardian?.secondaryPhone ? phoneDigits(body.guardian.secondaryPhone) : null;
    if (body.guardian) body.guardian.phone = phoneDigits(body.guardian.phone) ?? "";
    await db.$transaction(async (tx) => {
      const profile = profileData(body, "update");
      const endereco = body.address
        ? { street: body.address.street ?? null, neighborhood: body.address.neighborhood ?? null, streetNumber: body.address.number ?? null }
        : {};
      if (body.fullName || Object.keys(profile).length || body.address) {
        await tx.child.update({ where: { id: childId }, data: { fullName: body.fullName, ...profile, ...endereco } });
      }
      if (body.guardian?.id) {
        const vinculo = await tx.childGuardian.findUnique({
          where: { childId_guardianId: { childId, guardianId: body.guardian.id } },
          select: { guardianId: true },
        });
        if (!vinculo) throw new HttpError(404, "Responsável não encontrado nesta ficha.");
        await tx.guardian.update({
          where: { id: body.guardian.id },
          data: { fullName: body.guardian.fullName, phone: body.guardian.phone, secondaryPhone },
        });
        await tx.childGuardian.update({
          where: { childId_guardianId: { childId, guardianId: body.guardian.id } },
          data: { relationship: body.guardian.relationship },
        });
      } else if (body.guardian?.phone) {
        await linkGuardian(tx, childId, { fullName: body.guardian.fullName, relationship: body.guardian.relationship, phone: body.guardian.phone, secondaryPhone });
      }
      for (const medication of body.medications ?? []) {
        const data = { name: medication.name, dose: medication.dose, period: medication.period, schedule: medication.schedule, instructions: medication.instructions };
        if (medication.removed && medication.id) await tx.medication.updateMany({ where: { id: medication.id, childId }, data: { removedAt: new Date() } });
        else if (medication.id) await tx.medication.updateMany({ where: { id: medication.id, childId }, data });
        else await tx.medication.create({ data: { childId, ...data } });
      }
      for (const restriction of body.restrictions ?? []) {
        if (restriction.termId && !await tx.restrictionTerm.findFirst({ where: { id: restriction.termId, scope: restriction.scope, active: true }, select: { id: true } })) {
          throw new HttpError(400, "A restrição escolhida não está no catálogo.");
        }
        if (restriction.removed && restriction.id) {
          await tx.childRestriction.updateMany({ where: { id: restriction.id, childId }, data: { removedAt: new Date() } });
          continue;
        }
        const data = { scope: restriction.scope, termId: restriction.termId ?? null, originalText: restriction.termId ? null : restriction.originalText ?? null, notes: restriction.notes ?? null };
        if (restriction.id) await tx.childRestriction.updateMany({ where: { id: restriction.id, childId }, data });
        else await tx.childRestriction.create({ data: { childId, ...data } });
      }
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId, action: "child.care_updated", targetId: childId } });
    });
    return reply.code(204).send();
  });

  app.post("/api/v1/editions/:editionId/children/:childId/confirmation", async (request, reply) => {
    const params = readInput(childParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "enrollments:manage", true);
    if (!scope) return;
    const ids = classroomsOf(scope, "enrollments:manage");
    if (ids !== "all") {
      const enrollment = await enrollmentFor(db, params.editionId, params.childId, null);
      const classroomId = enrollment?.classroom?.id ?? null;
      if (!enrollment || !classroomId || !ids.includes(classroomId)) return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
    }
    await confirmChildEnrollment(db, { ...params, actorId: scope.actor.userId });
    return reply.code(204).send();
  });

  app.delete("/api/v1/editions/:editionId/children/:childId", async (request, reply) => {
    const params = readInput(childParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "children:delete", true);
    if (!scope) return;
    const ids = classroomsOf(scope, "children:delete");
    if (ids !== "all") {
      const enrollment = await enrollmentFor(db, params.editionId, params.childId, null);
      const classroomId = enrollment?.classroom?.id ?? null;
      if (!enrollment || !classroomId || !ids.includes(classroomId)) return reply.code(404).send({ message: "Criança não encontrada nesta edição." });
    }
    await deleteChild(db, { ...params, actorId: scope.actor.userId });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/restriction-terms", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    if (!await access.requireEdition(request, reply, editionId, "children:read", false)) return;
    return db.restrictionTerm.findMany({ where: { active: true }, orderBy: [{ scope: "asc" }, { label: "asc" }], select: { id: true, label: true, scope: true } });
  });

  app.post("/api/v1/restriction-terms", async (request, reply) => {
    const actor = await access.requireAnywhere(request, reply, "restrictions:write");
    if (!actor) return;
    const input = readInput(termSchema, request.body);
    const normalized = normalizeName(input.label);
    const existing = await db.restrictionTerm.findMany({ where: { scope: input.scope }, select: { label: true } });
    if (existing.some((term) => normalizeName(term.label) === normalized)) throw new HttpError(409, "Já existe um termo equivalente no catálogo. Use o termo existente.");
    const term = await db.restrictionTerm.create({ data: { label: input.label, scope: input.scope, createdById: actor.userId } });
    return reply.code(201).send({ id: term.id, label: term.label, scope: term.scope });
  });

  app.post("/api/v1/editions/:editionId/restriction-assist", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    if (!await access.requireEdition(request, reply, editionId, "children:edit", false)) return;
    const input = readInput(assistSchema, request.body);
    const terms = await db.restrictionTerm.findMany({ where: { scope: input.scope, active: true }, select: { id: true, label: true } });
    const matches = terms.filter((term) => normalizeName(term.label) === normalizeName(input.text));
    return {
      corrected: null,
      assistanceAvailable: false,
      message: "A correção automática de escrita está indisponível. Revise o texto manualmente. O cadastro pode continuar.",
      matches,
    };
  });
}

async function protegeCoordenacao(db: PrismaClient, actorVolunteerId: string, userId: string) {
  const alvo = await db.user.findUnique({ where: { id: userId }, select: { volunteerId: true } });
  if (!alvo || !await ehCoordenacaoAtiva(db, alvo.volunteerId)) return false;
  return !await ehCoordenacaoAtiva(db, actorVolunteerId);
}
