import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  comparePresentationAssignments, isoDate, isoDateSchema, isOperationalDate, presentationAssignmentSchema, samePresentationAssignment, utcDate,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { allowsClassroom, classroomsOf } from "./alcance.js";
import { MENSAGEM_DIA_PREPARACAO } from "./dias-edicao.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
const editionParams = z.object({ editionId: z.uuid() });

function assertPresentationScope(scope: Scope, permission: "presentations:create" | "presentations:edit" | "presentations:delete", classroomId: string | null) {
  if (classroomId) {
    if (!allowsClassroom(scope, permission, classroomId)) throw new HttpError(403, "Acesso indisponível.");
    return;
  }
  if (classroomsOf(scope, permission) !== "all") throw new HttpError(403, "Acesso indisponível.");
}

async function assertEditionDate(db: PrismaClient, editionId: string, date: string, edition: { startDate: Date; endDate: Date }) {
  const operating = await db.editionOperatingDay.findMany({ where: { editionId }, select: { date: true } });
  if (operating.length > 0) {
    const allowed = new Set(operating.map((row) => isoDate(row.date)));
    if (!allowed.has(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
  } else if (date < isoDate(edition.startDate) || date > isoDate(edition.endDate)) {
    throw new HttpError(400, "A data precisa estar dentro do período da edição.");
  }
  if (!isOperationalDate(date)) throw new HttpError(400, MENSAGEM_DIA_PREPARACAO);
}

async function assertClassroom(db: PrismaClient, editionId: string, classroomId: string | null, exigirAtiva = false) {
  if (!classroomId) return;
  const classroom = await db.classroom.findFirst({ where: { id: classroomId, editionId }, select: { id: true, active: true } });
  if (!classroom) throw new HttpError(400, "A turma não pertence a esta edição.");
  if (exigirAtiva && !classroom.active) throw new HttpError(409, "Esta turma está inativa e não recebe novas atribuições.");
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
    const ids = classroomsOf(scope, "presentations:read");
    if (ids !== "all" && ids.length === 0) return { assignments: [] };
    const rows = await db.presentationAssignment.findMany({
      where: { editionId, ...(ids === "all" ? {} : { classroomId: { in: [...ids] } }) },
      include: { classroom: { select: { name: true } } },
    });
    return { assignments: rows.map(publicar).sort(comparePresentationAssignments) };
  });

  app.post("/api/v1/editions/:editionId/presentation-assignments", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "presentations:create", true);
    if (!scope) return;
    const input = readInput(presentationAssignmentSchema, request.body);
    assertPresentationScope(scope, "presentations:create", input.classroomId);
    await assertEditionDate(db, editionId, input.date, scope.edition);
    await assertClassroom(db, editionId, input.classroomId, true);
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
    const scope = await access.requireEdition(request, reply, params.editionId, "presentations:edit", true);
    if (!scope) return;
    const input = readInput(presentationAssignmentSchema, request.body);
    const current = await db.presentationAssignment.findFirst({ where: { id: params.assignmentId, editionId: params.editionId }, select: { id: true, kind: true, classroomId: true } });
    if (!current) return reply.code(404).send({ message: "Atribuição não encontrada." });
    assertPresentationScope(scope, "presentations:edit", current.classroomId);
    assertPresentationScope(scope, "presentations:edit", input.classroomId);
    if (input.kind !== current.kind) throw new HttpError(400, "O tipo da atribuição não pode ser alterado.");
    await assertEditionDate(db, params.editionId, input.date, scope.edition);
    await assertClassroom(db, params.editionId, input.classroomId, input.classroomId !== current.classroomId);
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
    const scope = await access.requireEdition(request, reply, params.editionId, "presentations:delete", true);
    if (!scope) return;
    const current = await db.presentationAssignment.findFirst({ where: { id: params.assignmentId, editionId: params.editionId }, select: { id: true, classroomId: true } });
    if (!current) return reply.code(404).send({ message: "Atribuição não encontrada." });
    assertPresentationScope(scope, "presentations:delete", current.classroomId);
    await db.presentationAssignment.delete({ where: { id: current.id } });
    return reply.code(204).send();
  });
}
