import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  comparePresentationAssignments, isoDate, isoDateSchema, presentationAssignmentSchema, samePresentationAssignment, utcDate,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
const editionParams = z.object({ editionId: z.uuid() });

function assertPresentationWriter(scope: Scope) {
  if (scope.role !== "COORDINATION") throw new HttpError(403, "Acesso indisponível.");
}

async function assertEditionDate(db: PrismaClient, editionId: string, date: string, edition: { startDate: Date; endDate: Date }) {
  const operating = await db.editionOperatingDay.findMany({ where: { editionId }, select: { date: true } });
  if (operating.length > 0) {
    const allowed = new Set(operating.map((row) => isoDate(row.date)));
    if (!allowed.has(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
    return;
  }
  if (date < isoDate(edition.startDate) || date > isoDate(edition.endDate)) throw new HttpError(400, "A data precisa estar dentro do período da edição.");
}

async function assertClassroom(db: PrismaClient, editionId: string, classroomId: string | null) {
  if (!classroomId) return;
  const classroom = await db.classroom.findFirst({ where: { id: classroomId, editionId }, select: { id: true } });
  if (!classroom) throw new HttpError(400, "A turma não pertence a esta edição.");
}

type AtribuicaoGravada = {
  date: string;
  kind: "MUSIC" | "THEATER" | "PRAYER";
  prayerMoment: "OPENING" | "BREAKFAST" | "LUNCH" | "AFTERNOON_SNACK" | null;
  classroomId: string | null;
  freeResponsible: string | null;
};

async function assertSemCopiaExata(db: PrismaClient, editionId: string, input: AtribuicaoGravada, ignoreId?: string) {
  const existentes = await db.presentationAssignment.findMany({
    where: {
      editionId,
      date: utcDate(input.date),
      kind: input.kind,
      prayerMoment: input.prayerMoment,
      ...(ignoreId ? { id: { not: ignoreId } } : {}),
    },
    select: { date: true, kind: true, prayerMoment: true, classroomId: true, freeResponsible: true },
  });
  const repetida = existentes.some((row) => samePresentationAssignment({
    date: isoDate(row.date),
    kind: row.kind,
    prayerMoment: row.prayerMoment,
    classroomId: row.classroomId,
    freeResponsible: row.freeResponsible,
  }, input));
  if (repetida) throw new HttpError(409, "Esta atribuição já está registrada.");
}

function publicar(row: {
  id: string;
  date: Date;
  kind: "MUSIC" | "THEATER" | "PRAYER";
  prayerMoment: "OPENING" | "BREAKFAST" | "LUNCH" | "AFTERNOON_SNACK" | null;
  classroomId: string | null;
  freeResponsible: string | null;
  classroom: { name: string } | null;
}) {
  return {
    id: row.id,
    date: isoDate(row.date),
    kind: row.kind,
    prayerMoment: row.prayerMoment,
    classroomId: row.classroomId,
    classroomName: row.classroom?.name ?? null,
    freeResponsible: row.freeResponsible,
  };
}

export function registerPresentations(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/editions/:editionId/presentation-assignments", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "presentations:read", false);
    if (!scope) return;
    const rows = await db.presentationAssignment.findMany({
      where: { editionId },
      include: { classroom: { select: { name: true } } },
    });
    return { assignments: rows.map(publicar).sort(comparePresentationAssignments) };
  });

  app.post("/api/v1/editions/:editionId/presentation-assignments", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "presentations:write", true);
    if (!scope) return;
    assertPresentationWriter(scope);
    const input = readInput(presentationAssignmentSchema, request.body);
    await assertEditionDate(db, editionId, input.date, scope.edition);
    await assertClassroom(db, editionId, input.classroomId);
    const created = await db.$transaction(async (tx) => {
      await assertSemCopiaExata(tx as PrismaClient, editionId, input);
      return tx.presentationAssignment.create({
        data: {
          editionId,
          date: utcDate(input.date),
          kind: input.kind,
          prayerMoment: input.prayerMoment,
          classroomId: input.classroomId,
          freeResponsible: input.freeResponsible,
          createdById: scope.actor.userId,
        },
        select: { id: true },
      });
    });
    return reply.code(201).send({ id: created.id });
  });

  app.patch("/api/v1/editions/:editionId/presentation-assignments/:assignmentId", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), assignmentId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "presentations:write", true);
    if (!scope) return;
    assertPresentationWriter(scope);
    const input = readInput(presentationAssignmentSchema, request.body);
    const current = await db.presentationAssignment.findFirst({ where: { id: params.assignmentId, editionId: params.editionId }, select: { id: true, kind: true } });
    if (!current) return reply.code(404).send({ message: "Atribuição não encontrada." });
    if (input.kind !== current.kind) throw new HttpError(400, "O tipo da atribuição não pode ser alterado.");
    await assertEditionDate(db, params.editionId, input.date, scope.edition);
    await assertClassroom(db, params.editionId, input.classroomId);
    await db.$transaction(async (tx) => {
      await assertSemCopiaExata(tx as PrismaClient, params.editionId, input, current.id);
      await tx.presentationAssignment.update({
        where: { id: current.id },
        data: {
          date: utcDate(input.date),
          kind: input.kind,
          prayerMoment: input.prayerMoment,
          classroomId: input.classroomId,
          freeResponsible: input.freeResponsible,
        },
      });
    });
    return reply.code(204).send();
  });

  app.delete("/api/v1/editions/:editionId/presentation-assignments/:assignmentId", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), assignmentId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "presentations:write", true);
    if (!scope) return;
    assertPresentationWriter(scope);
    const current = await db.presentationAssignment.findFirst({ where: { id: params.assignmentId, editionId: params.editionId }, select: { id: true } });
    if (!current) return reply.code(404).send({ message: "Atribuição não encontrada." });
    await db.presentationAssignment.delete({ where: { id: current.id } });
    return reply.code(204).send();
  });
}
