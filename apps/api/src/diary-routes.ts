import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { diaryEntrySchema, diaryEntryUpdateSchema, isoDate, isoDateSchema, isOperationalDate } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { allows, allowsClassroom } from "./alcance.js";
import { podeAlterarRelato, podeExcluirRelato } from "./diary-access.js";
import type { PermissionId } from "@colonia/shared";
import { MENSAGEM_DIA_PREPARACAO } from "./dias-edicao.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
const diaryParams = z.object({ editionId: z.uuid(), classroomId: z.uuid() });
const entryParams = diaryParams.extend({ entryId: z.uuid() });

const autorSelecionado = { select: { volunteer: { select: { fullName: true } } } } as const;

type RelatoAtual = {
  id: string;
  createdById: string;
  withdrawnAt: Date | null;
  kind: "ACTIVITY" | "OBSERVATION" | "HAPPENING";
  title: string;
  date: Date;
  createdAt: Date;
  updatedAt: Date;
  createdBy: { volunteer: { fullName: string } };
};

function modera(scope: Scope) {
  return allows(scope, "diary:moderate");
}

function mutavel(scope: Scope, relato: { createdById: string; withdrawnAt: Date | null }) {
  return podeAlterarRelato(modera(scope), relato.createdById, scope.actor.userId, Boolean(relato.withdrawnAt));
}

function publicarResumo(scope: Scope, relato: RelatoAtual) {
  const podeMudar = mutavel(scope, relato);
  return {
    id: relato.id,
    date: isoDate(relato.date),
    kind: relato.kind,
    title: relato.title,
    authorName: relato.createdBy.volunteer.fullName,
    createdAt: relato.createdAt,
    updatedAt: relato.updatedAt,
    withdrawnAt: relato.withdrawnAt,
    editable: podeMudar,
    withdrawable: podeMudar,
    deletable: podeExcluirRelato(modera(scope), relato.createdById, scope.actor.userId),
  };
}

async function diasOficiais(db: PrismaClient, editionId: string) {
  const rows = await db.editionOperatingDay.findMany({ where: { editionId }, select: { date: true }, orderBy: { date: "asc" } });
  return rows.map((row) => isoDate(row.date));
}

async function assertDiaOficial(db: PrismaClient, edition: Scope["edition"], date: string) {
  const start = isoDate(edition.startDate);
  const end = isoDate(edition.endDate);
  if (date < start || date > end) throw new HttpError(400, "A data precisa estar dentro do período da edição.");
  const oficiais = await diasOficiais(db, edition.id);
  if (oficiais.length === 0) throw new HttpError(400, "Cadastre os dias oficiais de funcionamento antes de registrar o diário.");
  if (!oficiais.includes(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
  if (!isOperationalDate(date)) throw new HttpError(400, MENSAGEM_DIA_PREPARACAO);
  return date;
}

function assertTurma(scope: Scope, permission: PermissionId, classroomId: string) {
  if (!allowsClassroom(scope, permission, classroomId)) throw new HttpError(403, "Acesso indisponível.");
}

async function assertTurmaDaEdicao(db: PrismaClient, editionId: string, classroomId: string, exigirAtiva = false) {
  const turma = await db.classroom.findFirst({ where: { id: classroomId, editionId }, select: { id: true, active: true } });
  if (!turma) throw new HttpError(404, "Turma não encontrada.");
  if (exigirAtiva && !turma.active) throw new HttpError(409, "Esta turma está inativa e não recebe novas atribuições.");
}

function assertPodeAlterar(scope: Scope, relato: { createdById: string; withdrawnAt: Date | null }) {
  if (relato.withdrawnAt) throw new HttpError(409, "Este relato foi retirado e não pode ser alterado.");
  if (!podeAlterarRelato(modera(scope), relato.createdById, scope.actor.userId, false)) {
    throw new HttpError(403, "Acesso indisponível.");
  }
}

export function registerDiary(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/editions/:editionId/classrooms/:classroomId/diary", async (request, reply) => {
    const params = readInput(diaryParams, request.params);
    const date = readInput(z.object({ date: isoDateSchema }).strict(), request.query).date;
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:read", false);
    if (!scope) return;
    assertTurma(scope, "diary:read", params.classroomId);
    await assertTurmaDaEdicao(db, params.editionId, params.classroomId);
    const entries = await db.classroomDiaryEntry.findMany({
      where: { editionId: params.editionId, classroomId: params.classroomId, date: new Date(`${date}T00:00:00.000Z`) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true, date: true, kind: true, title: true, createdAt: true, updatedAt: true, withdrawnAt: true, createdById: true,
        createdBy: autorSelecionado,
      },
    });
    return { date, entries: entries.map((entry) => publicarResumo(scope, entry)) };
  });

  app.get("/api/v1/editions/:editionId/classrooms/:classroomId/diary/:entryId", async (request, reply) => {
    const params = readInput(entryParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:read", false);
    if (!scope) return;
    assertTurma(scope, "diary:read", params.classroomId);
    const entry = await db.classroomDiaryEntry.findFirst({
      where: { id: params.entryId, editionId: params.editionId, classroomId: params.classroomId },
      select: {
        id: true, date: true, kind: true, title: true, body: true, createdAt: true, updatedAt: true, withdrawnAt: true, createdById: true,
        createdBy: autorSelecionado,
        revisions: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, action: true, kind: true, title: true, body: true, createdAt: true, actor: autorSelecionado },
        },
      },
    });
    if (!entry) return reply.code(404).send({ message: "Relato não encontrado." });
    return {
      ...publicarResumo(scope, entry),
      body: entry.body,
      revisions: entry.revisions.map((revision) => ({
        id: revision.id,
        action: revision.action,
        kind: revision.kind,
        title: revision.title,
        body: revision.body,
        actorName: revision.actor.volunteer.fullName,
        createdAt: revision.createdAt,
      })),
    };
  });

  app.post("/api/v1/editions/:editionId/classrooms/:classroomId/diary", async (request, reply) => {
    const params = readInput(diaryParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:create", true);
    if (!scope) return;
    assertTurma(scope, "diary:create", params.classroomId);
    const input = readInput(diaryEntrySchema, request.body);
    const date = await assertDiaOficial(db, scope.edition, input.date);
    await assertTurmaDaEdicao(db, params.editionId, params.classroomId, true);
    const day = new Date(`${date}T00:00:00.000Z`);
    const created = await db.$transaction(async (tx) => {
      const entry = await tx.classroomDiaryEntry.create({
        data: {
          editionId: params.editionId,
          classroomId: params.classroomId,
          date: day,
          kind: input.kind,
          title: input.title,
          body: input.body,
          createdById: scope.actor.userId,
        },
      });
      await tx.classroomDiaryRevision.create({
        data: {
          entryId: entry.id,
          actorId: scope.actor.userId,
          action: "CREATED",
          kind: input.kind,
          title: input.title,
          body: input.body,
        },
      });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "diary.created", targetId: entry.id } });
      return entry;
    });
    return reply.code(201).send({ id: created.id });
  });

  app.patch("/api/v1/editions/:editionId/classrooms/:classroomId/diary/:entryId", async (request, reply) => {
    const params = readInput(entryParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:edit", true);
    if (!scope) return;
    assertTurma(scope, "diary:edit", params.classroomId);
    const input = readInput(diaryEntryUpdateSchema, request.body);
    const current = await db.classroomDiaryEntry.findFirst({
      where: { id: params.entryId, editionId: params.editionId, classroomId: params.classroomId },
      select: { id: true, createdById: true, withdrawnAt: true },
    });
    if (!current) return reply.code(404).send({ message: "Relato não encontrado." });
    assertPodeAlterar(scope, current);
    await db.$transaction(async (tx) => {
      const updated = await tx.classroomDiaryEntry.updateMany({
        where: { id: current.id, withdrawnAt: null },
        data: { kind: input.kind, title: input.title, body: input.body },
      });
      if (!updated.count) throw new HttpError(409, "Este relato foi retirado e não pode ser alterado.");
      await tx.classroomDiaryRevision.create({
        data: {
          entryId: current.id,
          actorId: scope.actor.userId,
          action: "EDITED",
          kind: input.kind,
          title: input.title,
          body: input.body,
        },
      });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "diary.edited", targetId: current.id } });
    });
    return reply.code(204).send();
  });

  app.post("/api/v1/editions/:editionId/classrooms/:classroomId/diary/:entryId/withdraw", async (request, reply) => {
    const params = readInput(entryParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:edit", true);
    if (!scope) return;
    assertTurma(scope, "diary:edit", params.classroomId);
    readInput(z.object({}).strict(), request.body ?? {});
    const current = await db.classroomDiaryEntry.findFirst({
      where: { id: params.entryId, editionId: params.editionId, classroomId: params.classroomId },
      select: { id: true, createdById: true, withdrawnAt: true, kind: true, title: true, body: true },
    });
    if (!current) return reply.code(404).send({ message: "Relato não encontrado." });
    assertPodeAlterar(scope, current);
    await db.$transaction(async (tx) => {
      const updated = await tx.classroomDiaryEntry.updateMany({
        where: { id: current.id, withdrawnAt: null },
        data: { withdrawnAt: new Date(), withdrawnById: scope.actor.userId },
      });
      if (!updated.count) throw new HttpError(409, "Este relato foi retirado e não pode ser alterado.");
      await tx.classroomDiaryRevision.create({
        data: {
          entryId: current.id,
          actorId: scope.actor.userId,
          action: "WITHDRAWN",
          kind: current.kind,
          title: current.title,
          body: current.body,
        },
      });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "diary.withdrawn", targetId: current.id } });
    });
    return reply.code(204).send();
  });

  app.delete("/api/v1/editions/:editionId/classrooms/:classroomId/diary/:entryId", async (request, reply) => {
    const params = readInput(entryParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "diary:delete", true);
    if (!scope) return;
    assertTurma(scope, "diary:delete", params.classroomId);
    const current = await db.classroomDiaryEntry.findFirst({
      where: { id: params.entryId, editionId: params.editionId, classroomId: params.classroomId },
      select: { id: true, createdById: true },
    });
    if (!current) return reply.code(404).send({ message: "Relato não encontrado." });
    if (!podeExcluirRelato(modera(scope), current.createdById, scope.actor.userId)) throw new HttpError(403, "Acesso indisponível.");
    await db.$transaction(async (tx) => {
      await tx.classroomDiaryRevision.deleteMany({ where: { entryId: current.id } });
      await tx.classroomDiaryEntry.delete({ where: { id: current.id } });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "diary.deleted", targetId: current.id } });
    });
    return reply.code(204).send();
  });
}
