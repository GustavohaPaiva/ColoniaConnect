import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  activitySchema, activityUpdateSchema, audiencesOverlap, canCancelTask, executesTask, fromCents, isoDate, isoDateSchema, ledgerBalance,
  ageOn, ledgerSchema, occurrenceSchema, purchaseSchema, scheduleDecision, sponsorSchema, taskSchema, taskStartsPending,
  todayInSaoPaulo, toCents, type ActivityView,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { permits } from "./permissions.js";
import { notifyUsers, usersBy } from "./notify.js";
import { simplePdf, spreadsheet } from "./pdf.js";
import { decodeFile, HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
const editionParams = z.object({ editionId: z.uuid() });
const levelLabel = { GREEN: "verde", YELLOW: "amarelo", ORANGE: "laranja", RED: "vermelho" };
const typeLabel = { BEHAVIOR: "Comportamento", HEALTH: "Saúde", ACCIDENT: "Acidente", CONFLICT: "Conflito", LOST_ITEM: "Objeto perdido", OTHER: "Outros" };

function assertOccurred(date: string) {
  if (date > todayInSaoPaulo()) throw new HttpError(400, "Informe uma data já ocorrida. Esta versão não lança previsões.");
}

type ActivityRecord = {
  view: ActivityView;
  endTime: string | null;
  notes: string | null;
};

function storedEnd(value: string | null | undefined) {
  return value ? value : null;
}

function storedNotes(value: string | null | undefined) {
  const notes = value?.trim();
  return notes ? notes : null;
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

function assertScheduleWriter(scope: Scope) {
  if (scope.role !== "COORDINATION") throw new HttpError(403, "Acesso indisponível.");
}

async function activityRecords(db: PrismaClient, editionId: string, date: string): Promise<ActivityRecord[]> {
  const rows = await db.activity.findMany({
    where: { editionId, date: new Date(`${date}T00:00:00.000Z`) },
    include: { classrooms: { select: { classroomId: true } } },
  });
  return rows.map((row) => ({
    endTime: row.endTime,
    notes: row.notes,
    view: {
      id: row.id, origin: row.origin, date, startTime: row.startTime, endTime: row.endTime ?? row.startTime, wholeEdition: row.wholeEdition,
      teamId: row.teamId, classroomIds: row.classrooms.map((item) => item.classroomId), title: row.title, createdById: row.createdById,
    },
  }));
}

function activityViews(records: ActivityRecord[]) {
  return records.map((record) => record.view);
}

function ordenarProgramacao(records: ActivityRecord[]) {
  return records.slice().sort((left, right) =>
    left.view.startTime.localeCompare(right.view.startTime)
    || (left.endTime ?? "99:99").localeCompare(right.endTime ?? "99:99")
    || left.view.title.localeCompare(right.view.title, "pt-BR")
    || left.view.id.localeCompare(right.view.id));
}

function publicarAtividade(record: ActivityRecord) {
  return { ...record.view, endTime: record.endTime, notes: record.notes };
}

function podeVerAtividade(scope: Scope, item: ActivityView) {
  return scope.role === "COORDINATION" || item.wholeEdition || Boolean(scope.classroomId && item.classroomIds.includes(scope.classroomId)) || Boolean(scope.teamId && item.teamId === scope.teamId) || item.origin === "GENERAL";
}

async function notifySchedule(db: PrismaClient, editionId: string, activity: { title: string; startTime: string; endTime: string | null }, decision: ReturnType<typeof scheduleDecision>, actorId: string) {
  const faixa = activity.endTime ? `${activity.startTime}–${activity.endTime}` : activity.startTime;
  for (const local of decision.overshadowed) {
    await notifyUsers(db, editionId, [local.createdById], { kind: "schedule.conflict", title: "A programação geral prevaleceu", body: `${activity.title} (${faixa}) prevalece sobre ${local.title} (${local.startTime}–${local.endTime}). Realoque a atividade local. Os horários locais não foram alterados.` });
  }
  for (const local of decision.localSignals) {
    await notifyUsers(db, editionId, [local.createdById, actorId], { kind: "schedule.signal", title: "Atividades locais no mesmo horário", body: `${activity.title} e ${local.title} usam o mesmo público ou recurso. Não há precedência automática entre elas.` });
  }
  if (decision.generalSignals.length) {
    await notifyUsers(db, editionId, [actorId], { kind: "schedule.signal", title: "Programações gerais sobrepostas", body: "Há outra programação geral no mesmo horário e público. Nada foi apagado." });
  }
}

export function registerWork(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/notifications", async (request, reply) => {
    const current = await access.actor(request);
    if (!current) return reply.code(401).send({ message: "Entre novamente." });
    if (current.mustChangePassword) return reply.code(403).send({ message: "Troque a senha para continuar." });
    return db.notification.findMany({ where: { userId: current.userId }, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, editionId: true, kind: true, title: true, body: true, readAt: true, createdAt: true } });
  });

  app.post("/api/v1/notifications/:id/read", async (request, reply) => {
    const current = await access.actor(request);
    if (!current) return reply.code(401).send({ message: "Entre novamente." });
    const { id } = readInput(z.object({ id: z.uuid() }), request.params);
    const result = await db.notification.updateMany({ where: { id, userId: current.userId, readAt: null }, data: { readAt: new Date() } });
    if (!result.count && !await db.notification.findFirst({ where: { id, userId: current.userId }, select: { id: true } })) {
      return reply.code(404).send({ message: "Aviso não encontrado." });
    }
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/occurrences", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "occurrences:read", false);
    if (!scope) return;
    const rows = await db.occurrence.findMany({
      where: { enrollment: { editionId, ...(scope.role === "CLASS_COORDINATOR" ? { classroomId: scope.classroomId } : {}) } },
      orderBy: { createdAt: "desc" }, take: 200,
      include: { enrollment: { select: { child: { select: { fullName: true } }, classroom: { select: { name: true } } } }, author: { select: { volunteer: { select: { fullName: true } } } }, revisions: { orderBy: { createdAt: "asc" }, include: { actor: { select: { volunteer: { select: { fullName: true } } } } } } },
    });
    return rows.map((row) => ({
      id: row.id, description: row.description, type: row.type, level: row.level, alertCoordination: row.alertCoordination, status: row.status,
      child: row.enrollment.child.fullName, classroom: row.enrollment.classroom?.name ?? null, author: row.author.volunteer.fullName, createdAt: row.createdAt,
      revisions: row.revisions.map((revision) => ({ ...revision, actor: revision.actor.volunteer.fullName })),
    }));
  });

  app.post("/api/v1/editions/:editionId/occurrences", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "occurrences:write", true);
    if (!scope) return;
    const input = readInput(occurrenceSchema, request.body);
    const enrollment = await db.enrollment.findFirst({ where: { id: input.enrollmentId, editionId, status: "CONFIRMED", ...(scope.role === "CLASS_COORDINATOR" ? { classroomId: scope.classroomId } : {}) }, include: { classroom: { select: { name: true } } } });
    if (!enrollment) return reply.code(404).send({ message: "A criança confirmada não foi encontrada na sua turma." });
    const occurrence = await db.$transaction(async (tx) => {
      const created = await tx.occurrence.create({ data: { enrollmentId: enrollment.id, createdBy: scope.actor.userId, description: input.description, type: input.type, level: input.level, alertCoordination: input.alertCoordination, severity: "LOW" } });
      await tx.occurrenceRevision.create({ data: { occurrenceId: created.id, actorId: scope.actor.userId, description: input.description, type: input.type, level: input.level, alertCoordination: input.alertCoordination, status: "OPEN" } });
      return created;
    });
    if (input.alertCoordination) {
      await notifyUsers(db, editionId, await usersBy(db, { editionId, role: "COORDINATION" }), {
        kind: "occurrence.alert", title: "Ocorrência com aviso à coordenação",
        body: `${enrollment.classroom?.name ?? "Turma"} registrou um aviso. A cor ${levelLabel[input.level]} não dispara este aviso; ele foi marcado separadamente.`,
      });
    }
    return reply.code(201).send({ id: occurrence.id });
  });

  app.patch("/api/v1/editions/:editionId/occurrences/:occurrenceId", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), occurrenceId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "occurrences:write", true);
    if (!scope) return;
    const input = readInput(occurrenceSchema.omit({ enrollmentId: true }).extend({ status: z.enum(["OPEN", "CLOSED"]).optional() }), request.body);
    const current = await db.occurrence.findFirst({ where: { id: params.occurrenceId, enrollment: { editionId: params.editionId, ...(scope.role === "CLASS_COORDINATOR" ? { classroomId: scope.classroomId } : {}) } } });
    if (!current) return reply.code(404).send({ message: "Ocorrência não encontrada." });
    await db.$transaction(async (tx) => {
      await tx.occurrence.update({ where: { id: current.id }, data: { description: input.description, type: input.type, level: input.level, alertCoordination: input.alertCoordination, status: input.status ?? current.status, closedAt: input.status === "CLOSED" ? new Date() : input.status === "OPEN" ? null : current.closedAt, closedById: input.status === "CLOSED" ? scope.actor.userId : input.status === "OPEN" ? null : current.closedById } });
      await tx.occurrenceRevision.create({ data: { occurrenceId: current.id, actorId: scope.actor.userId, description: input.description, type: input.type, level: input.level, alertCoordination: input.alertCoordination, status: input.status ?? current.status } });
    });
    if (input.alertCoordination && !current.alertCoordination) {
      await notifyUsers(db, params.editionId, await usersBy(db, { editionId: params.editionId, role: "COORDINATION" }), { kind: "occurrence.alert", title: "Ocorrência com aviso à coordenação", body: "Um registro passou a solicitar aviso da coordenação geral." });
    }
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/activities", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "schedule:read", false);
    if (!scope) return;
    const date = readInput(z.object({ date: isoDateSchema }).strict(), request.query).date;
    const visible = ordenarProgramacao((await activityRecords(db, editionId, date)).filter((item) => podeVerAtividade(scope, item.view)));
    const conflicts = await db.scheduleConflict.findMany({ where: { editionId, localActivity: { createdById: scope.role === "COORDINATION" ? undefined : scope.actor.userId } }, include: { generalActivity: true, localActivity: true } });
    return { activities: visible.map(publicarAtividade), conflicts: conflicts.map((conflict) => ({ general: { title: conflict.generalActivity.title, startTime: conflict.generalActivity.startTime, endTime: conflict.generalActivity.endTime }, local: { title: conflict.localActivity.title, startTime: conflict.localActivity.startTime, endTime: conflict.localActivity.endTime } })) };
  });

  app.post("/api/v1/editions/:editionId/activities", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "schedule:write", true);
    if (!scope) return;
    assertScheduleWriter(scope);
    const input = readInput(activitySchema, request.body);
    await assertEditionDate(db, editionId, input.date, scope.edition);
    const classroomIds = input.classroomIds ?? [];
    const wholeEdition = Boolean(input.wholeEdition);
    if (!wholeEdition && !classroomIds.length) throw new HttpError(400, "Escolha uma ou mais turmas, ou toda a colônia.");
    if (classroomIds.length && await db.classroom.count({ where: { editionId, id: { in: classroomIds } } }) !== classroomIds.length) throw new HttpError(400, "Há uma turma fora desta edição.");
    const endTime = storedEnd(input.endTime);
    const notes = storedNotes(input.notes);
    const incoming: ActivityView = { id: "new", origin: "GENERAL", date: input.date, startTime: input.startTime, endTime: endTime ?? input.startTime, wholeEdition, teamId: null, classroomIds, title: input.title, createdById: scope.actor.userId };
    const decision = scheduleDecision(activityViews(await activityRecords(db, editionId, input.date)), incoming);
    if (decision.type === "blocked") {
      const detail = decision.conflicts.map((item) => `${item.title} (${item.startTime}–${item.endTime})`).join("; ");
      throw new HttpError(409, `A programação geral tem prioridade neste horário: ${detail}. Escolha outro horário.`);
    }
    const created = await db.$transaction(async (tx) => {
      const activity = await tx.activity.create({ data: { editionId, title: input.title, date: new Date(`${input.date}T00:00:00.000Z`), startTime: input.startTime, endTime, origin: "GENERAL", teamId: null, wholeEdition, notes, createdById: scope.actor.userId, classrooms: { create: classroomIds.map((classroomId) => ({ classroomId, editionId })) } } });
      for (const local of decision.overshadowed) {
        await tx.scheduleConflict.create({ data: { editionId, generalActivityId: activity.id, localActivityId: local.id } });
      }
      return activity;
    });
    await notifySchedule(db, editionId, created, decision, scope.actor.userId);
    return reply.code(201).send({ id: created.id, signals: decision.localSignals.length + decision.generalSignals.length, overshadowed: decision.overshadowed.length });
  });

  app.patch("/api/v1/editions/:editionId/activities/:activityId", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), activityId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "schedule:write", true);
    if (!scope) return;
    assertScheduleWriter(scope);
    const input = readInput(activityUpdateSchema, request.body);
    await assertEditionDate(db, params.editionId, input.date, scope.edition);
    const current = await db.activity.findFirst({ where: { id: params.activityId, editionId: params.editionId }, include: { classrooms: { select: { classroomId: true } } } });
    if (!current) return reply.code(404).send({ message: "Atividade não encontrada." });
    const endTime = storedEnd(input.endTime);
    const notes = storedNotes(input.notes);
    const incoming: ActivityView = {
      id: current.id, origin: current.origin, date: input.date, startTime: input.startTime, endTime: endTime ?? input.startTime,
      wholeEdition: current.wholeEdition, teamId: current.teamId, classroomIds: current.classrooms.map((item) => item.classroomId),
      title: input.title, createdById: current.createdById,
    };
    const others = activityViews(await activityRecords(db, params.editionId, input.date)).filter((item) => item.id !== current.id);
    const decision = scheduleDecision(others, incoming);
    if (decision.type === "blocked") {
      const detail = decision.conflicts.map((item) => `${item.title} (${item.startTime}–${item.endTime})`).join("; ");
      throw new HttpError(409, `A programação geral tem prioridade neste horário: ${detail}. Escolha outro horário.`);
    }
    const updated = await db.$transaction(async (tx) => {
      await tx.scheduleConflict.deleteMany({ where: { editionId: params.editionId, OR: [{ generalActivityId: current.id }, { localActivityId: current.id }] } });
      const activity = await tx.activity.update({ where: { id: current.id }, data: { title: input.title, date: new Date(`${input.date}T00:00:00.000Z`), startTime: input.startTime, endTime, notes } });
      for (const local of decision.overshadowed) {
        await tx.scheduleConflict.create({ data: { editionId: params.editionId, generalActivityId: activity.id, localActivityId: local.id } });
      }
      return activity;
    });
    await notifySchedule(db, params.editionId, updated, decision, scope.actor.userId);
    return reply.code(204).send();
  });

  app.delete("/api/v1/editions/:editionId/activities/:activityId", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), activityId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "schedule:write", true);
    if (!scope) return;
    assertScheduleWriter(scope);
    const current = await db.activity.findFirst({ where: { id: params.activityId, editionId: params.editionId }, select: { id: true } });
    if (!current) return reply.code(404).send({ message: "Atividade não encontrada." });
    await db.$transaction(async (tx) => {
      await tx.scheduleConflict.deleteMany({ where: { editionId: params.editionId, OR: [{ generalActivityId: current.id }, { localActivityId: current.id }] } });
      await tx.activity.delete({ where: { id: current.id } });
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/tasks", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "tasks:read", false);
    if (!scope) return;
    const rows = await db.task.findMany({
      where: scope.role === "COORDINATION" ? { editionId } : { editionId, OR: [{ createdById: scope.actor.userId }, { targetClassroomId: scope.classroomId }, { targetTeamId: scope.teamId }] },
      orderBy: { createdAt: "desc" }, include: { events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { volunteer: { select: { fullName: true } } } } } }, assignee: { select: { fullName: true } }, targetTeam: { select: { name: true } }, targetClassroom: { select: { name: true } } },
    });
    return rows.map((task) => ({ ...task, assigneeName: task.assignee?.fullName ?? null, events: task.events.map((event) => ({ action: event.action, note: event.note, at: event.createdAt, actor: event.actor.volunteer.fullName })) }));
  });

  app.post("/api/v1/editions/:editionId/tasks", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "tasks:write", true);
    if (!scope) return;
    const input = readInput(taskSchema, request.body);
    if (scope.role === "CLASS_COORDINATOR" && input.targetClassroomId && input.targetClassroomId !== scope.classroomId) throw new HttpError(403, "A tarefa da turma precisa ser da sua sala.");
    if (input.targetTeamId && !await db.team.findFirst({ where: { id: input.targetTeamId, editionId }, select: { id: true } })) throw new HttpError(400, "A equipe não pertence a esta edição.");
    if (input.targetClassroomId && !await db.classroom.findFirst({ where: { id: input.targetClassroomId, editionId }, select: { id: true } })) throw new HttpError(400, "A turma não pertence a esta edição.");
    const pending = taskStartsPending({ creatorRole: scope.role, creatorTeamId: scope.teamId, creatorClassroomId: scope.classroomId, targetTeamId: input.targetTeamId ?? null, targetClassroomId: input.targetClassroomId ?? null });
    const task = await db.$transaction(async (tx) => {
      const created = await tx.task.create({ data: { editionId, title: input.title, details: input.details, createdById: scope.actor.userId, targetTeamId: input.targetTeamId ?? null, targetClassroomId: input.targetClassroomId ?? null, assigneeVolunteerId: input.assigneeVolunteerId ?? null, status: pending ? "PENDING_APPROVAL" : "READY" } });
      await tx.taskEvent.create({ data: { taskId: created.id, actorId: scope.actor.userId, action: "created", note: pending ? "Aguardando aprovação da coordenação geral." : null } });
      return created;
    });
    if (pending) await notifyUsers(db, editionId, await usersBy(db, { editionId, role: "COORDINATION" }), { kind: "task.approval", title: "Pedido entre setores", body: `${input.title} aguarda aprovação antes de ser executada.` });
    else await notifyUsers(db, editionId, input.targetTeamId ? await usersBy(db, { editionId, teamId: input.targetTeamId }) : await usersBy(db, { editionId, classroomId: input.targetClassroomId ?? undefined }), { kind: "task.ready", title: "Nova tarefa", body: input.title });
    return reply.code(201).send({ id: task.id, status: task.status });
  });

  app.post("/api/v1/editions/:editionId/tasks/:taskId/:action", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), taskId: z.uuid(), action: z.enum(["approve", "cancel", "complete", "reopen", "assign"]) }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, params.action === "approve" ? "tasks:approve" : "tasks:write", true);
    if (!scope) return;
    const body = readInput(z.object({ note: z.string().trim().max(500).optional(), volunteerId: z.uuid().optional() }).strict(), request.body ?? {});
    const task = await db.task.findFirst({ where: { id: params.taskId, editionId: params.editionId } });
    if (!task) return reply.code(404).send({ message: "Tarefa não encontrada." });
    const actor = { userId: scope.actor.userId, role: scope.role, teamId: scope.teamId, classroomId: scope.classroomId };
    if (params.action === "approve") {
      if (!permits(scope.role, "tasks:approve")) return reply.code(403).send({ message: "Acesso indisponível." });
      if (task.status !== "PENDING_APPROVAL") throw new HttpError(409, "Esta tarefa não está aguardando aprovação.");
      await db.task.update({ where: { id: task.id }, data: { status: "READY", approvedById: scope.actor.userId, approvedAt: new Date() } });
      await db.taskEvent.create({ data: { taskId: task.id, actorId: scope.actor.userId, action: "approved" } });
      await notifyUsers(db, params.editionId, [task.createdById], { kind: "task.ready", title: "Tarefa aprovada", body: task.title });
    } else if (params.action === "cancel") {
      if (!canCancelTask(actor, task)) return reply.code(403).send({ message: "Acesso indisponível." });
      if (task.status === "DONE" || task.status === "CANCELLED") throw new HttpError(409, "Cancelar não conclui a tarefa. Reabra uma tarefa concluída se ela precisar voltar.");
      await db.task.update({ where: { id: task.id }, data: { status: "CANCELLED", cancelledById: scope.actor.userId, cancelledAt: new Date() } });
      await db.taskEvent.create({ data: { taskId: task.id, actorId: scope.actor.userId, action: "cancelled", note: body.note } });
    } else if (params.action === "complete") {
      if (!executesTask(actor, task)) return reply.code(403).send({ message: "Acesso indisponível." });
      if (task.status === "PENDING_APPROVAL") throw new HttpError(409, "Esta tarefa ainda depende da aprovação da coordenação geral.");
      if (task.status !== "READY") throw new HttpError(409, "Esta tarefa não está pronta para conclusão.");
      await db.task.update({ where: { id: task.id }, data: { status: "DONE", completedById: scope.actor.userId, completedAt: new Date() } });
      await db.taskEvent.create({ data: { taskId: task.id, actorId: scope.actor.userId, action: "completed" } });
    } else if (params.action === "reopen") {
      if (!executesTask(actor, task)) return reply.code(403).send({ message: "Acesso indisponível." });
      if (task.status !== "DONE") throw new HttpError(409, "Somente uma tarefa concluída pode ser reaberta.");
      await db.task.update({ where: { id: task.id }, data: { status: "READY", completedAt: null, completedById: null } });
      await db.taskEvent.create({ data: { taskId: task.id, actorId: scope.actor.userId, action: "reopened", note: body.note ?? "Reaberta pelo responsável da execução." } });
    } else {
      if (!executesTask(actor, task) && task.createdById !== scope.actor.userId) return reply.code(403).send({ message: "Acesso indisponível." });
      if (!body.volunteerId) throw new HttpError(400, "Escolha quem vai executar.");
      const assignee = await db.editionAssignment.findFirst({ where: { editionId: params.editionId, volunteerId: body.volunteerId, active: true } });
      const matches = assignee && ((task.targetClassroomId && assignee.classroomId === task.targetClassroomId) || (task.targetTeamId && assignee.teamId === task.targetTeamId));
      if (!matches) throw new HttpError(400, "A pessoa escolhida não pertence ao destino da tarefa.");
      await db.task.update({ where: { id: task.id }, data: { assigneeVolunteerId: body.volunteerId } });
      await db.taskEvent.create({ data: { taskId: task.id, actorId: scope.actor.userId, action: "assigned" } });
    }
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/ledger", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "finance:read", false);
    if (!scope) return;
    const entries = await db.ledgerEntry.findMany({ where: { editionId }, orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }], select: { id: true, direction: true, amount: true, description: true, occurredOn: true, category: true, reversesId: true, purchaseId: true, sponsorId: true, createdAt: true } });
    const plain = entries.map((entry) => ({ ...entry, amount: entry.amount.toFixed(2), occurredOn: isoDate(entry.occurredOn) }));
    return { balance: ledgerBalance(plain), entries: plain };
  });

  app.post("/api/v1/editions/:editionId/ledger", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "finance:write", true);
    if (!scope) return;
    const input = readInput(ledgerSchema, request.body);
    assertOccurred(input.occurredOn);
    const entry = await db.ledgerEntry.create({ data: { editionId, direction: input.direction, amount: input.amount, description: input.description, occurredOn: new Date(`${input.occurredOn}T00:00:00.000Z`), category: input.category, createdById: scope.actor.userId } });
    await db.auditLog.create({ data: { actorId: scope.actor.userId, editionId, action: "ledger.created", targetId: entry.id } });
    return reply.code(201).send({ id: entry.id });
  });

  app.post("/api/v1/editions/:editionId/ledger/:entryId/reverse", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), entryId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "finance:reverse", true);
    if (!scope) return;
    const note = readInput(z.object({ description: z.string().trim().max(200).optional() }).strict(), request.body ?? {});
    const original = await db.ledgerEntry.findFirst({ where: { id: params.entryId, editionId: params.editionId }, include: { reversedBy: true } });
    if (!original) return reply.code(404).send({ message: "Lançamento não encontrado." });
    if (original.reversesId) throw new HttpError(409, "Um estorno não pode ser estornado por este fluxo.");
    if (original.reversedBy) throw new HttpError(409, "Este lançamento já foi estornado.");
    const reversal = await db.ledgerEntry.create({ data: { editionId: params.editionId, direction: original.direction === "IN" ? "OUT" : "IN", amount: original.amount, description: note.description || `Estorno: ${original.description}`, occurredOn: new Date(`${todayInSaoPaulo()}T00:00:00.000Z`), category: "estorno", reversesId: original.id, sponsorId: original.sponsorId, createdById: scope.actor.userId } });
    await db.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "ledger.reversed", targetId: original.id } });
    return reply.code(201).send({ id: reversal.id });
  });

  app.get("/api/v1/editions/:editionId/purchases", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    if (!await access.requireEdition(request, reply, editionId, "purchases:read", false)) return;
    const rows = await db.purchase.findMany({ where: { editionId }, orderBy: { occurredOn: "desc" }, select: { id: true, description: true, amount: true, occurredOn: true, notes: true, receiptName: true, createdAt: true, entry: { select: { id: true } } } });
    return rows.map((row) => ({ ...row, amount: row.amount.toFixed(2), occurredOn: isoDate(row.occurredOn), hasReceipt: Boolean(row.receiptName) }));
  });

  app.post("/api/v1/editions/:editionId/purchases", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "purchases:write", true);
    if (!scope) return;
    const input = readInput(purchaseSchema, request.body);
    assertOccurred(input.occurredOn);
    const key = request.headers["idempotency-key"]?.toString().slice(0, 80) || null;
    const receipt = decodeFile(input.receiptBase64, "O comprovante");
    const existing = key ? await db.purchase.findFirst({ where: { editionId, idempotencyKey: key }, include: { entry: true } }) : null;
    if (existing) {
      if (existing.amount.toFixed(2) !== input.amount || existing.description !== input.description) throw new HttpError(409, "Esta chave já foi usada em outra compra.");
      return reply.code(200).send({ id: existing.id, ledgerEntryId: existing.entry?.id ?? null });
    }
    try {
      const purchase = await db.$transaction(async (tx) => {
        const created = await tx.purchase.create({ data: { editionId, description: input.description, amount: input.amount, occurredOn: new Date(`${input.occurredOn}T00:00:00.000Z`), notes: input.notes, receiptName: input.receiptName, receiptData: receipt, idempotencyKey: key, createdById: scope.actor.userId } });
        const entry = await tx.ledgerEntry.create({ data: { editionId, direction: "OUT", amount: input.amount, description: input.description, occurredOn: created.occurredOn, category: "compra", purchaseId: created.id, createdById: scope.actor.userId } });
        return { id: created.id, ledgerEntryId: entry.id };
      });
      return reply.code(201).send(purchase);
    } catch (error) {
      if (key && typeof error === "object" && error && "code" in error && error.code === "P2002") {
        const again = await db.purchase.findFirst({ where: { editionId, idempotencyKey: key }, include: { entry: true } });
        if (again && again.amount.toFixed(2) === input.amount) return reply.code(200).send({ id: again.id, ledgerEntryId: again.entry?.id ?? null });
      }
      throw error;
    }
  });

  app.get("/api/v1/editions/:editionId/purchases/:purchaseId/receipt", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), purchaseId: z.uuid() }), request.params);
    if (!await access.requireEdition(request, reply, params.editionId, "purchases:read", false)) return;
    const purchase = await db.purchase.findFirst({ where: { id: params.purchaseId, editionId: params.editionId }, select: { receiptName: true, receiptData: true } });
    if (!purchase?.receiptData) return reply.code(404).send({ message: "Comprovante não anexado." });
    return reply.header("content-disposition", `attachment; filename="${encodeURIComponent(purchase.receiptName || "comprovante")}"`).type("application/octet-stream").send(purchase.receiptData);
  });

  app.get("/api/v1/editions/:editionId/sponsors", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    if (!await access.requireEdition(request, reply, editionId, "sponsors:read", false)) return;
    const sponsors = await db.sponsor.findMany({ where: { editionId }, orderBy: { name: "asc" }, include: { entries: { select: { id: true, amount: true, direction: true } } } });
    return sponsors.map((sponsor) => ({ id: sponsor.id, name: sponsor.name, contact: sponsor.contact, promisedSupport: sponsor.promisedSupport, delivery: sponsor.delivery, counterpart: sponsor.counterpart, hasLogo: Boolean(sponsor.logoData), received: ledgerBalance(sponsor.entries.map((entry) => ({ direction: entry.direction, amount: entry.amount.toFixed(2) }))) }));
  });

  app.post("/api/v1/editions/:editionId/sponsors", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "sponsors:write", true);
    if (!scope) return;
    const input = readInput(sponsorSchema, request.body);
    const sponsor = await db.sponsor.create({ data: { editionId, name: input.name, contact: input.contact, promisedSupport: input.promisedSupport, delivery: input.delivery, counterpart: input.counterpart, logoName: input.logoName, logoData: decodeFile(input.logoBase64, "A logo"), createdById: scope.actor.userId } });
    return reply.code(201).send({ id: sponsor.id });
  });

  app.post("/api/v1/editions/:editionId/sponsors/:sponsorId/receipts", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), sponsorId: z.uuid() }), request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "finance:write", true);
    if (!scope) return;
    const input = readInput(ledgerSchema.pick({ amount: true, occurredOn: true, description: true }), request.body);
    assertOccurred(input.occurredOn);
    if (!await db.sponsor.findFirst({ where: { id: params.sponsorId, editionId: params.editionId }, select: { id: true } })) return reply.code(404).send({ message: "Patrocinador não encontrado." });
    const key = request.headers["idempotency-key"]?.toString().slice(0, 80) || null;
    const existing = key ? await db.ledgerEntry.findFirst({ where: { editionId: params.editionId, idempotencyKey: key } }) : null;
    if (existing) return reply.code(200).send({ id: existing.id });
    const entry = await db.ledgerEntry.create({ data: { editionId: params.editionId, sponsorId: params.sponsorId, direction: "IN", amount: input.amount, description: input.description, occurredOn: new Date(`${input.occurredOn}T00:00:00.000Z`), category: "patrocínio", idempotencyKey: key, createdById: scope.actor.userId } });
    return reply.code(201).send({ id: entry.id });
  });

  app.get("/api/v1/editions/:editionId/reports/:kind", async (request, reply) => {
    const params = readInput(z.object({ editionId: z.uuid(), kind: z.enum(["enrollments", "attendance", "kitchen", "finance", "operations"]) }), request.params);
    const query = readInput(z.object({ format: z.enum(["csv", "pdf"]), date: isoDateSchema.optional(), classroomId: z.uuid().optional() }).strict(), request.query);
    const permission = params.kind === "kitchen" ? "kitchen:read" : params.kind === "finance" ? "finance:read" : params.kind === "operations" ? "tasks:read" : params.kind === "attendance" ? "attendance:read" : "enrollments:read";
    const scope = await access.requireEdition(request, reply, params.editionId, permission, false);
    if (!scope) return;
    if (scope.role === "CLASS_COORDINATOR" && query.classroomId && query.classroomId !== scope.classroomId) return reply.code(403).send({ message: "Acesso indisponível." });
    if (params.kind === "attendance" && scope.role === "CLASS_COORDINATOR" && !scope.classroomId) return reply.code(403).send({ message: "Acesso indisponível." });
    const classroomId = scope.role === "CLASS_COORDINATOR" ? scope.classroomId : query.classroomId;
    const rows = await reportRows(db, scope, params.kind, query.date, classroomId);
    const filename = `${params.kind}-${scope.edition.year}.${query.format === "pdf" ? "pdf" : "csv"}`;
    if (query.format === "pdf") return reply.header("content-disposition", `attachment; filename="${filename}"`).type("application/pdf").send(simplePdf(rows[0][0], rows.slice(1).map((row) => row.join(" · "))));
    return reply.header("content-disposition", `attachment; filename="${filename}"`).type("text/csv; charset=utf-8").send(spreadsheet(rows));
  });

  app.get("/api/v1/editions/:editionId/summary", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const loaded = await access.loadScope(request, editionId);
    if (!loaded.ok) return accessDenied(reply, loaded.reason);
    const scope = loaded.scope;
    const date = defaultDate(scope);
    if (scope.role === "KITCHEN") {
      return { role: scope.role, date, hint: "O preparo usa a chamada do dia. Abra a cozinha para ver presentes, restrições e cardápio." };
    }
    if (scope.role === "FINANCE" || scope.role === "PURCHASING") {
      const ledger = scope.role === "FINANCE" ? await db.ledgerEntry.findMany({ where: { editionId }, select: { direction: true, amount: true } }) : [];
      const purchases = await db.purchase.count({ where: { editionId } });
      return { role: scope.role, purchases, balance: scope.role === "FINANCE" ? ledgerBalance(ledger.map((entry) => ({ direction: entry.direction, amount: entry.amount.toFixed(2) }))) : null };
    }
    const tasks = await db.task.count({ where: { editionId, status: scope.role === "COORDINATION" ? "PENDING_APPROVAL" : { in: ["READY", "PENDING_APPROVAL"] }, ...(scope.role === "CLASS_COORDINATOR" ? { targetClassroomId: scope.classroomId } : {}), ...(scope.teamId && scope.role !== "COORDINATION" && scope.role !== "CLASS_COORDINATOR" ? { targetTeamId: scope.teamId } : {}) } });
    return { role: scope.role, date, pendingTasks: tasks, readOnly: scope.edition.status === "CLOSED", ageReferenceDate: isoDate(scope.edition.ageReferenceDate) };
  });

  void audiencesOverlap;
  void fromCents;
  void toCents;
  void typeLabel;
}

function accessDenied(reply: FastifyReply, reason: "unauthenticated" | "password" | "forbidden" | "closed") {
  const status = reason === "unauthenticated" ? 401 : reason === "closed" ? 409 : 403;
  const message = reason === "unauthenticated" ? "Entre novamente." : reason === "password" ? "Troque a senha para continuar." : reason === "closed" ? "Esta edição está encerrada e não pode ser alterada." : "Acesso indisponível.";
  return reply.code(status).send({ message });
}

function defaultDate(scope: Scope) {
  const today = todayInSaoPaulo();
  const start = isoDate(scope.edition.startDate);
  const end = isoDate(scope.edition.endDate);
  if (today < start) return start;
  if (today > end) return end;
  return today;
}

async function reportRows(db: PrismaClient, scope: Scope, kind: string, date: string | undefined, classroomId: string | null | undefined) {
  if (kind === "enrollments") {
    const rows = await db.enrollment.findMany({ where: { editionId: scope.edition.id, ...(classroomId ? { classroomId } : {}) }, orderBy: [{ classroom: { name: "asc" } }, { registeredAt: "asc" }], include: { child: { select: { fullName: true, birthDate: true } }, classroom: { select: { name: true } } } });
    return [["Inscrições", scope.edition.name], ["Criança", "Nascimento", "Idade na edição", "Turma", "Situação"], ...rows.map((row) => [row.child.fullName, isoDate(row.child.birthDate), String(ageOn(isoDate(row.child.birthDate), isoDate(scope.edition.ageReferenceDate))), row.classroom?.name ?? "Sem turma", row.status])];
  }
  if (kind === "attendance") {
    const day = date ?? defaultDate(scope);
    const rows = await db.enrollment.findMany({ where: { editionId: scope.edition.id, status: "CONFIRMED", ...(classroomId ? { classroomId } : {}) }, include: { child: { select: { fullName: true } }, classroom: { select: { name: true } }, attendance: { where: { date: new Date(`${day}T00:00:00.000Z`) } } } });
    return [["Presença", day], ["Criança", "Turma", "Situação"], ...rows.map((row) => [row.child.fullName, row.classroom?.name ?? "", row.attendance[0]?.status === "PRESENT" ? "Presente" : row.attendance[0]?.status === "ABSENT" ? "Ausente" : "Não marcado"])];
  }
  if (kind === "kitchen") {
    const day = date ?? defaultDate(scope);
    const marks = await db.attendance.findMany({ where: { date: new Date(`${day}T00:00:00.000Z`), status: "PRESENT", enrollment: { editionId: scope.edition.id } }, select: { enrollment: { select: { classroom: { select: { name: true } }, child: { select: { fullName: true, restrictions: { where: { removedAt: null, scope: { in: ["DIETARY", "FOOD_ALLERGY"] } }, select: { notes: true, originalText: true, correctedText: true, term: { select: { label: true } } } } } } } } } });
    return [["Restrições de quem está presente", day], ["Criança", "Turma", "Restrição", "Observação"], ...marks.flatMap((mark) => mark.enrollment.child.restrictions.map((restriction) => [mark.enrollment.child.fullName, mark.enrollment.classroom?.name ?? "", restriction.term?.label ?? restriction.correctedText ?? restriction.originalText ?? "", restriction.notes ?? ""]))];
  }
  if (kind === "finance") {
    const entries = await db.ledgerEntry.findMany({ where: { editionId: scope.edition.id }, orderBy: { occurredOn: "asc" } });
    const plain = entries.map((entry) => ({ direction: entry.direction, amount: entry.amount.toFixed(2) }));
    return [["Financeiro", scope.edition.name], ["Data", "Tipo", "Valor", "Categoria", "Descrição"], ...entries.map((entry) => [isoDate(entry.occurredOn), entry.direction === "IN" ? "Entrada" : "Saída", entry.amount.toFixed(2), entry.category, entry.description]), ["Saldo", "", ledgerBalance(plain), "", ""]];
  }
  const tasks = await db.task.findMany({ where: { editionId: scope.edition.id }, orderBy: { createdAt: "desc" } });
  const taskRows = [["Tarefas e ocorrências", scope.edition.name], ["Tarefa", "Situação", "Destino"], ...tasks.map((task) => [task.title, task.status, task.targetTeamId ? "Equipe" : "Turma"])];
  if (!permits(scope.role, "occurrences:read")) return taskRows;
  const occurrences = await db.occurrence.findMany({ where: { enrollment: { editionId: scope.edition.id, ...(classroomId ? { classroomId } : {}) } }, include: { enrollment: { select: { child: { select: { fullName: true } } } } } });
  return [...taskRows, ["Ocorrência", "Tipo", "Cor", "Aviso", "Situação"], ...occurrences.map((item) => [item.enrollment.child.fullName, typeLabel[item.type], levelLabel[item.level], item.alertCoordination ? "Sim" : "Não", item.status])];
}

