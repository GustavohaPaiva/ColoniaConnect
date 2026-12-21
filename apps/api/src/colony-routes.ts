import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  ageOn, buildEditionDraft, closeEditionSchema, dateYear, defaultOperationalDay,
  eachDate, editionCreateSchema, isoDate, isoDateSchema, kitchenView, marksSchema,
  isOperationalDate, menuSchema, operatingDaysSchema, reopenSchema, sortedUniqueDates, todayInSaoPaulo, visitorSchema,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { allows, allowsClassroom, classroomClause, classroomsOf } from "./alcance.js";
import { destinoVisivel, podeRegistrarPessoa, resumirPresenca, rosterDaEdicao } from "./atuacao.js";
import { edicoesComPermissao, prepararCoordenacaoDaNovaEdicao } from "./concessoes.js";
import { resolveEnrollment } from "./enrollment-flow.js";
import { assertOperationalEditionDay } from "./dias-edicao.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
const editionParams = z.object({ editionId: z.uuid() });
const callParams = z.object({ editionId: z.uuid(), classroomId: z.uuid() });

async function operatingDaySet(db: PrismaClient, editionId: string) {
  const rows = await db.editionOperatingDay.findMany({ where: { editionId }, select: { date: true }, orderBy: { date: "asc" } });
  return rows.map((row) => isoDate(row.date));
}

function juntarRotulos(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function rotuloDiaBrasileiro(iso: string) {
  return iso.split("-").reverse().join("/");
}

async function historicoDosDias(db: PrismaClient, editionId: string, removed: string[]) {
  const dates = removed.map((date) => new Date(`${date}T00:00:00.000Z`));
  const [atividades, apresentacoes, chamadas, diarios, cardapios, presencas, presencasEquipe, visitantes] = await Promise.all([
    db.activity.findMany({ where: { editionId, date: { in: dates } }, select: { date: true }, distinct: ["date"] }),
    db.presentationAssignment.findMany({ where: { editionId, date: { in: dates } }, select: { date: true }, distinct: ["date"] }),
    db.attendanceCall.findMany({ where: { editionId, date: { in: dates } }, select: { date: true }, distinct: ["date"] }),
    db.classroomDiaryEntry.findMany({ where: { editionId, date: { in: dates } }, select: { date: true }, distinct: ["date"] }),
    db.dailyMenu.findMany({ where: { editionId, date: { in: dates } }, select: { date: true } }),
    db.attendance.findMany({ where: { date: { in: dates }, enrollment: { editionId } }, select: { date: true }, distinct: ["date"] }),
    db.staffAttendance.findMany({ where: { editionId, date: { in: dates } }, select: { date: true }, distinct: ["date"] }),
    db.visitorDay.findMany({ where: { editionId, date: { in: dates } }, select: { date: true } }),
  ]);
  const porDia = new Map<string, Set<string>>();
  const marcar = (rows: Array<{ date: Date }>, tipo: string) => {
    for (const row of rows) {
      const iso = isoDate(row.date);
      const atual = porDia.get(iso) ?? new Set<string>();
      atual.add(tipo);
      porDia.set(iso, atual);
    }
  };
  marcar(atividades, "atividades");
  marcar(apresentacoes, "apresentações");
  marcar(chamadas, "chamadas");
  marcar(diarios, "diários");
  marcar(cardapios, "cardápios");
  marcar([...presencas, ...presencasEquipe, ...visitantes], "registros de presença");
  return porDia;
}

function mensagemDiasComHistorico(porDia: Map<string, Set<string>>) {
  const partes = [...porDia.entries()]
    .sort(([esquerda], [direita]) => esquerda.localeCompare(direita))
    .map(([dia, tipos]) => `${rotuloDiaBrasileiro(dia)} (${juntarRotulos([...tipos])})`);
  return `Não é possível remover dias com histórico: ${partes.join("; ")}.`;
}

function dateWithin(edition: Scope["edition"], date: string, operatingDays?: readonly string[]) {
  if (operatingDays && operatingDays.length > 0) {
    if (!operatingDays.includes(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
    return date;
  }
  const start = isoDate(edition.startDate);
  const end = isoDate(edition.endDate);
  if (date < start || date > end) throw new HttpError(400, "A data precisa estar dentro do período da edição.");
  return date;
}

async function assertRecordableCallDate(db: PrismaClient, edition: Scope["edition"], date: string) {
  const bounded = dateWithin(edition, date);
  const operatingDays = await operatingDaySet(db, edition.id);
  return assertOperationalEditionDay(bounded, operatingDays, "Cadastre os dias oficiais de funcionamento antes de registrar a chamada.");
}

const vinculosDaEdicao = [
  ["assignments", "atribuição", "atribuições"],
  ["classrooms", "turma", "turmas"],
  ["teams", "equipe", "equipes"],
  ["enrollments", "matrícula", "matrículas"],
  ["calls", "chamada", "chamadas"],
  ["activities", "atividade no cronograma", "atividades no cronograma"],
  ["presentationAssignments", "responsável de apresentação", "responsáveis de apresentação"],
  ["conflicts", "conflito de cronograma", "conflitos de cronograma"],
  ["tasks", "tarefa", "tarefas"],
  ["operatingDays", "dia de funcionamento", "dias de funcionamento"],
  ["staffAttendance", "presença da equipe", "presenças da equipe"],
  ["visitors", "registro de visitantes", "registros de visitantes"],
  ["menus", "cardápio", "cardápios"],
  ["ledger", "lançamento financeiro", "lançamentos financeiros"],
  ["purchases", "compra", "compras"],
  ["sponsors", "patrocinador", "patrocinadores"],
  ["notifications", "notificação", "notificações"],
  ["auditLogs", "registro de auditoria", "registros de auditoria"],
  ["diaryEntries", "relato de diário", "relatos de diário"],
  ["participations", "participação", "participações"],
  ["permissions", "permissão", "permissões"],
  ["volunteerNotes", "registro de voluntário", "registros de voluntário"],
] as const;

function textoVinculos(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function motivoParaManterEdicao(status: string, counts: Record<string, number>, alteracoesDeEquipe: number) {
  if (status === "CLOSED") return "Esta edição está encerrada e faz parte do histórico. Ela não pode ser excluída.";
  const partes = vinculosDaEdicao.flatMap(([chave, singular, plural]) => {
    const total = counts[chave] ?? 0;
    return total > 0 ? [`${total} ${total === 1 ? singular : plural}`] : [];
  });
  if (alteracoesDeEquipe > 0) partes.push(`${alteracoesDeEquipe} ${alteracoesDeEquipe === 1 ? "alteração de presença da equipe" : "alterações de presença da equipe"}`);
  if (!partes.length) return null;
  return `Não é possível excluir esta edição. Ela possui ${textoVinculos(partes)}. Esses registros permanecem e a edição não é apagada em cascata.`;
}

function enrollmentTotals(rows: ReadonlyArray<{ status: string; _count: number }>) {
  const total = (status: string) => rows.find((item) => item.status === status)?._count ?? 0;
  return {
    confirmed: total("CONFIRMED"),
    reserved: total("RESERVED"),
    waitlisted: total("WAITLISTED"),
  };
}

const statusQuery = z.object({
  status: z.enum(["active", "inactive", "all"]).default("active"),
}).strict();

function filtroAtivo(status: "active" | "inactive" | "all") {
  if (status === "all") return {};
  return { active: status === "active" };
}

async function callState(db: PrismaClient, editionId: string, date: string, classroomId?: string | string[]) {
  const classrooms = await db.classroom.findMany({
    where: {
      editionId,
      AND: [
        ...(Array.isArray(classroomId) ? [{ id: { in: classroomId } }] : classroomId ? [{ id: classroomId }] : []),
        { OR: [{ active: true }, { enrollments: { some: { status: "CONFIRMED" } } }] },
      ],
    },
    orderBy: { minAge: "asc" },
    include: {
      enrollments: { where: { status: "CONFIRMED" }, include: { child: { select: { fullName: true } }, attendance: { where: { date: new Date(`${date}T00:00:00.000Z`) } } }, orderBy: { child: { fullName: "asc" } } },
      calls: { where: { date: new Date(`${date}T00:00:00.000Z`) }, include: { events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { volunteer: { select: { fullName: true } } } } } } } },
    },
  });
  return classrooms.map((classroom) => {
    const children = classroom.enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id, name: enrollment.child.fullName,
      status: enrollment.attendance[0]?.status === "PRESENT" || enrollment.attendance[0]?.status === "ABSENT" ? enrollment.attendance[0].status : null,
    }));
    const call = classroom.calls[0];
    const closed = Boolean(call?.closedAt);
    const complete = children.every((child) => child.status);
    return {
      id: classroom.id, name: classroom.name, capacity: classroom.capacity, closed,
      present: children.filter((child) => child.status === "PRESENT").length,
      absent: children.filter((child) => child.status === "ABSENT").length,
      unmarked: children.filter((child) => !child.status).length,
      complete, concluded: closed && complete, inconsistent: closed && !complete,
      children, events: (call?.events ?? []).map((event) => ({ action: event.action, justification: event.justification, at: event.createdAt, actor: event.actor.volunteer.fullName })),
    };
  });
}

export function registerColony(
  app: FastifyInstance,
  db: PrismaClient,
  access: Access,
  relogio: { now?: () => Date; beforeEditionCloseCommit?: () => Promise<void> } = {},
) {
  const agora = relogio.now ?? (() => new Date());
  app.get("/api/v1/editions", async (request, reply) => {
    const actor = await access.requireAnywhere(request, reply, ["editions:read", "access:manage"]);
    if (!actor) return;
    const leitura = await edicoesComPermissao(db, actor.volunteerId, "editions:read");
    const administracao = await edicoesComPermissao(db, actor.volunteerId, "access:manage");
    const permitidas = leitura === "todas" || administracao === "todas" ? "todas" : [...new Set([...leitura, ...administracao])];
    const rows = await db.edition.findMany({
      where: permitidas === "todas" ? {} : { id: { in: permitidas } },
      orderBy: [{ year: "desc" }, { name: "asc" }],
      include: { operatingDays: { select: { date: true }, orderBy: { date: "asc" } }, _count: { select: { enrollments: true, classrooms: true, activities: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      year: row.year,
      status: row.status,
      startDate: isoDate(row.startDate),
      endDate: isoDate(row.endDate),
      ageReferenceDate: isoDate(row.ageReferenceDate),
      operatingDays: row.operatingDays.map((day) => isoDate(day.date)),
      counts: row._count,
    }));
  });

  app.post("/api/v1/editions", async (request, reply) => {
    const actor = await access.requireAnywhere(request, reply, "editions:create");
    if (!actor) return;
    const body = readInput(editionCreateSchema, request.body);
    const input = buildEditionDraft(body.year, body.name);
    const duplicate = await db.edition.findFirst({ where: { year: input.year, name: input.name }, select: { id: true } });
    if (duplicate) throw new HttpError(409, "Já existe uma edição com este nome neste ano.");
    const edition = await db.$transaction(async (tx) => {
      const created = await tx.edition.create({
        data: {
          name: input.name,
          year: input.year,
          startDate: new Date(`${input.startDate}T00:00:00.000Z`),
          endDate: new Date(`${input.endDate}T00:00:00.000Z`),
          ageReferenceDate: new Date(`${input.ageReferenceDate}T00:00:00.000Z`),
        },
      });
      const coordenacao = await prepararCoordenacaoDaNovaEdicao(tx as PrismaClient, created.id, actor.volunteerId);
      if (!coordenacao) throw new HttpError(403, "Acesso indisponível.");
      return created;
    });
    return reply.code(201).send({ id: edition.id });
  });

  app.delete("/api/v1/editions/:editionId", async (request, reply) => {
    const scope = await access.requireEditionCatalog(request, reply, readInput(editionParams, request.params).editionId, "editions:delete", false);
    if (!scope) return;
    const { editionId } = readInput(editionParams, request.params);
    const edition = await db.edition.findUnique({
      where: { id: editionId },
      include: {
        _count: {
          select: {
            assignments: true, classrooms: true, teams: true, enrollments: true, calls: true,
            activities: true, presentationAssignments: true, conflicts: true, tasks: true, operatingDays: true, staffAttendance: true,
            visitors: true, menus: true, ledger: true, purchases: true, sponsors: true,
            notifications: true, auditLogs: true, diaryEntries: true,
            participations: true, permissions: true, volunteerNotes: true,
          },
        },
      },
    });
    if (!edition) return reply.code(404).send({ message: "Edição não encontrada." });
    const staffChanges = await db.staffAttendanceChange.count({ where: { editionId } });
    const motivo = motivoParaManterEdicao(edition.status, edition._count, staffChanges);
    if (motivo) throw new HttpError(409, motivo);
    await db.$transaction(async (tx) => {
      await tx.editionAccess.deleteMany({ where: { editionId } });
      await tx.edition.delete({ where: { id: editionId } });
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, ["editions:read", "access:manage"], false);
    if (!scope) return;
    const operatingDays = await operatingDaySet(db, editionId);
    return {
      id: scope.edition.id,
      name: scope.edition.name,
      year: scope.edition.year,
      status: scope.edition.status,
      startDate: isoDate(scope.edition.startDate),
      endDate: isoDate(scope.edition.endDate),
      ageReferenceDate: isoDate(scope.edition.ageReferenceDate),
      operatingDays,
    };
  });

  app.patch("/api/v1/editions/:editionId", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "editions:edit", true);
    if (!scope) return;
    const body = readInput(z.object({
      name: z.string().trim().min(3).max(120).optional(),
      ageReferenceDate: isoDateSchema.optional(),
      activate: z.boolean().optional(),
    }).strict(), request.body);
    if (body.activate && scope.edition.status !== "DRAFT") throw new HttpError(409, "Somente um rascunho pode ser ativado. Uma edição encerrada não reabre.");
    if (body.name) {
      const duplicate = await db.edition.findFirst({ where: { year: scope.edition.year, name: body.name, NOT: { id: editionId } }, select: { id: true } });
      if (duplicate) throw new HttpError(409, "Já existe uma edição com este nome neste ano.");
    }
    await db.edition.update({ where: { id: editionId }, data: {
      name: body.name, status: body.activate ? "ACTIVE" : undefined,
      ageReferenceDate: body.ageReferenceDate ? new Date(`${body.ageReferenceDate}T00:00:00.000Z`) : undefined,
    } });
    return { warning: body.ageReferenceDate ? "A data de referência foi alterada. As inscrições já feitas não mudam de turma automaticamente." : null };
  });

  app.put("/api/v1/editions/:editionId/operating-days", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "editions:edit", true);
    if (!scope) return;
    const body = readInput(operatingDaysSchema, request.body);
    const dates = sortedUniqueDates(body.dates);
    for (const date of dates) {
      if (dateYear(date) !== scope.edition.year) {
        throw new HttpError(400, `As datas precisam pertencer ao ano ${scope.edition.year}.`);
      }
    }
    const current = await operatingDaySet(db, editionId);
    const removed = current.filter((date) => !dates.includes(date));
    if (removed.length) {
      const historico = await historicoDosDias(db, editionId, removed);
      if (historico.size) throw new HttpError(409, mensagemDiasComHistorico(historico));
    }
    const periodStart = dates[0] ?? `${scope.edition.year}-01-01`;
    const periodEnd = dates[dates.length - 1] ?? `${scope.edition.year}-12-31`;
    await db.$transaction(async (tx) => {
      await tx.editionOperatingDay.deleteMany({ where: { editionId, date: { notIn: dates.map((date) => new Date(`${date}T00:00:00.000Z`)) } } });
      for (const date of dates) {
        await tx.editionOperatingDay.upsert({
          where: { editionId_date: { editionId, date: new Date(`${date}T00:00:00.000Z`) } },
          create: { editionId, date: new Date(`${date}T00:00:00.000Z`) },
          update: {},
        });
      }
      await tx.edition.update({
        where: { id: editionId },
        data: {
          startDate: new Date(`${periodStart}T00:00:00.000Z`),
          endDate: new Date(`${periodEnd}T00:00:00.000Z`),
        },
      });
    });
    return { dates };
  });

  app.get("/api/v1/editions/:editionId/classrooms", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const { status } = readInput(statusQuery, request.query);
    const scope = await access.requireEdition(request, reply, editionId, "classrooms:read", false);
    if (!scope) return;
    const ids = classroomsOf(scope, "classrooms:read");
    if (ids !== "all" && ids.length === 0) return [];
    const rows = await db.classroom.findMany({
      where: { editionId, ...filtroAtivo(status), ...(ids === "all" ? {} : { id: { in: ids } }) },
      select: { id: true, name: true, ageGroup: true, capacity: true, minAge: true, maxAge: true, active: true },
      orderBy: { minAge: "asc" },
    });
    const counts = await db.enrollment.groupBy({ by: ["classroomId", "status"], where: { editionId, classroomId: { in: rows.map((row) => row.id) } }, _count: true });
    return rows.map((row) => ({
      ...row,
      ...enrollmentTotals(counts.filter((item) => item.classroomId === row.id)),
    }));
  });

  app.get("/api/v1/editions/:editionId/classrooms/:classroomId", async (request, reply) => {
    const params = readInput(callParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "classrooms:read", false);
    if (!scope) return;
    if (!allowsClassroom(scope, "classrooms:read", params.classroomId)) {
      return reply.code(403).send({ message: "Acesso indisponível." });
    }
    const classroom = await db.classroom.findFirst({
      where: { id: params.classroomId, editionId: params.editionId },
      select: { id: true, name: true, ageGroup: true, capacity: true, minAge: true, maxAge: true, active: true },
    });
    if (!classroom) return reply.code(404).send({ message: "Turma não encontrada." });
    const reference = isoDate(scope.edition.ageReferenceDate);
    const [counts, enrollments, staff] = await Promise.all([
      db.enrollment.groupBy({ by: ["status"], where: { editionId: params.editionId, classroomId: classroom.id }, _count: true }),
      db.enrollment.findMany({
        where: { editionId: params.editionId, classroomId: classroom.id },
        orderBy: [{ child: { fullName: "asc" } }, { id: "asc" }],
        take: 501,
        select: { id: true, status: true, registeredAt: true, child: { select: { id: true, fullName: true, birthDate: true } } },
      }),
      rosterDaEdicao(db, params.editionId),
    ]);
    const children = enrollments.slice(0, 500);
    return {
      ...classroom,
      ...enrollmentTotals(counts),
      children: children.map((row) => ({
        enrollmentId: row.id,
        childId: row.child.id,
        fullName: row.child.fullName,
        age: ageOn(isoDate(row.child.birthDate), reference),
        status: row.status,
        registeredAt: row.registeredAt,
      })),
      childrenTruncated: enrollments.length > 500,
      staff: staff.filter((row) => row.classroomId === classroom.id).map((row) => ({ volunteerId: row.volunteerId, name: row.name, role: row.role })),
    };
  });

  app.get("/api/v1/editions/:editionId/enrollments", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const query = readInput(z.object({ cursor: z.uuid().optional() }).strict(), request.query);
    const scope = await access.requireEdition(request, reply, editionId, "enrollments:read", false);
    if (!scope) return;
    const ids = classroomsOf(scope, "enrollments:read");
    if (ids !== "all" && ids.length === 0) return reply.code(403).send({ message: "Acesso indisponível." });
    if (query.cursor && !await db.enrollment.findFirst({ where: { id: query.cursor, editionId }, select: { id: true } })) throw new HttpError(400, "Confira os dados informados.");
    const where = { editionId, ...(ids === "all" ? {} : { classroomId: { in: ids } }) };
    const rows = await db.enrollment.findMany({
      where, ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}), take: 26,
      orderBy: [{ registeredAt: "asc" }, { id: "asc" }],
      select: { id: true, status: true, registeredAt: true, child: { select: { fullName: true } }, classroom: { select: { name: true } } },
    });
    const items = rows.slice(0, 25);
    return { items, nextCursor: rows.length > 25 ? items[24].id : null };
  });

  for (const action of ["offer", "accept", "refuse", "confirm"] as const) {
    app.post(`/api/v1/editions/:editionId/enrollments/:enrollmentId/${action}`, async (request, reply) => {
      const params = readInput(z.object({ editionId: z.uuid(), enrollmentId: z.uuid() }), request.params);
      const body = readInput(z.object({ classroomId: z.uuid().optional() }).strict(), request.body ?? {});
      const scope = await access.requireEdition(request, reply, params.editionId, "enrollments:manage", true);
      if (!scope) return;
      const enrollment = await db.enrollment.findFirst({ where: { id: params.enrollmentId, editionId: params.editionId }, select: { classroomId: true } });
      if (!enrollment) return reply.code(404).send({ message: "Inscrição não encontrada." });
      const sala = enrollment.classroomId;
      if (sala && !allowsClassroom(scope, "enrollments:manage", sala)) return reply.code(403).send({ message: "Acesso indisponível." });
      if (!sala && (!body.classroomId || !allowsClassroom(scope, "enrollments:manage", body.classroomId))) {
        return reply.code(403).send({ message: "Acesso indisponível." });
      }
      await resolveEnrollment(db, { action, ...params, actorId: scope.actor.userId, classroomId: body.classroomId });
      return reply.code(204).send();
    });
  }

  app.get("/api/v1/editions/:editionId/teams", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "tasks:read", false);
    if (!scope) return;
    const { status } = readInput(statusQuery, request.query);
    return db.team.findMany({ where: { editionId, ...filtroAtivo(status) }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } });
  });

  app.get("/api/v1/editions/:editionId/calls", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "attendance:read", false);
    if (!scope) return;
    const date = dateWithin(scope.edition, readInput(z.object({ date: isoDateSchema }).strict(), request.query).date);
    const ids = classroomsOf(scope, "attendance:read");
    if (ids !== "all" && ids.length === 0) return { date, calls: [], visitors: null };
    const day = new Date(`${date}T00:00:00.000Z`);
    const [calls, visitors] = await Promise.all([
      callState(db, editionId, date, ids === "all" ? undefined : ids),
      allows(scope, "visitors:write") ? db.visitorDay.findUnique({ where: { editionId_date: { editionId, date: day } }, select: { count: true } }) : Promise.resolve(null),
    ]);
    return { date, calls, visitors: allows(scope, "visitors:write") ? visitors?.count ?? null : null };
  });

  app.put("/api/v1/editions/:editionId/calls/:classroomId", async (request, reply) => {
    const params = readInput(callParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "attendance:write", true);
    if (!scope) return;
    if (!allowsClassroom(scope, "attendance:write", params.classroomId)) return reply.code(403).send({ message: "Acesso indisponível." });
    const body = readInput(marksSchema, request.body);
    const date = await assertRecordableCallDate(db, scope.edition, body.date);
    const day = new Date(`${date}T00:00:00.000Z`);
    await db.$transaction(async (tx) => {
      const call = await tx.attendanceCall.findUnique({ where: { classroomId_date: { classroomId: params.classroomId, date: day } } });
      if (call?.closedAt) throw new HttpError(409, "Reabra a chamada para corrigir as presenças.");
      const enrollments = await tx.enrollment.findMany({ where: { editionId: params.editionId, classroomId: params.classroomId, status: "CONFIRMED" }, select: { id: true } });
      const allowed = new Set(enrollments.map((item) => item.id));
      for (const mark of body.marks) {
        if (!mark.enrollmentId || !allowed.has(mark.enrollmentId)) throw new HttpError(400, "Há uma criança que não pertence a esta chamada.");
        await tx.attendance.upsert({
          where: { enrollmentId_date: { enrollmentId: mark.enrollmentId, date: day } },
          create: { enrollmentId: mark.enrollmentId, date: day, status: mark.status, markedById: scope.actor.userId, markedAt: new Date() },
          update: { status: mark.status, markedById: scope.actor.userId, markedAt: new Date() },
        });
        await tx.attendanceChange.create({ data: { enrollmentId: mark.enrollmentId, date: day, status: mark.status, actorId: scope.actor.userId } });
      }
    });
    return reply.code(204).send();
  });

  app.post("/api/v1/editions/:editionId/calls/:classroomId/close", async (request, reply) => {
    const params = readInput(callParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "attendance:close", true);
    if (!scope) return;
    if (!allowsClassroom(scope, "attendance:close", params.classroomId)) return reply.code(403).send({ message: "Acesso indisponível." });
    const date = await assertRecordableCallDate(db, scope.edition, readInput(z.object({ date: isoDateSchema }).strict(), request.body).date);
    const day = new Date(`${date}T00:00:00.000Z`);
    await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM colonia.enrollments
        WHERE edition_id = ${params.editionId}::uuid AND classroom_id = ${params.classroomId}::uuid AND status = 'CONFIRMED'
        FOR UPDATE`;
      const marks = rows.length ? await tx.attendance.findMany({ where: { enrollmentId: { in: rows.map((row) => row.id) }, date: day, status: { in: ["PRESENT", "ABSENT"] } } }) : [];
      if (marks.length !== rows.length) throw new HttpError(409, `Ainda há ${rows.length - marks.length} criança(s) sem marcação. Presença e ausência precisam ser informadas; ninguém é lançado como ausente automaticamente.`);
      await tx.attendanceCall.upsert({
        where: { classroomId_date: { classroomId: params.classroomId, date: day } },
        create: { classroomId: params.classroomId, editionId: params.editionId, date: day, closedAt: new Date(), closedById: scope.actor.userId },
        update: { closedAt: new Date(), closedById: scope.actor.userId },
      });
      await tx.callEvent.create({ data: { classroomId: params.classroomId, date: day, action: "closed", actorId: scope.actor.userId } });
    });
    return reply.code(204).send();
  });

  app.post("/api/v1/editions/:editionId/calls/:classroomId/reopen", async (request, reply) => {
    const params = readInput(callParams, request.params);
    const scope = await access.requireEdition(request, reply, params.editionId, "attendance:reopen", true);
    if (!scope) return;
    if (!allowsClassroom(scope, "attendance:reopen", params.classroomId)) return reply.code(403).send({ message: "Acesso indisponível." });
    const body = readInput(reopenSchema, request.body);
    const date = await assertRecordableCallDate(db, scope.edition, body.date);
    const day = new Date(`${date}T00:00:00.000Z`);
    const call = await db.attendanceCall.findUnique({ where: { classroomId_date: { classroomId: params.classroomId, date: day } } });
    if (!call?.closedAt) throw new HttpError(409, "Esta chamada não está encerrada.");
    await db.$transaction(async (tx) => {
      await tx.attendanceCall.update({ where: { classroomId_date: { classroomId: params.classroomId, date: day } }, data: { closedAt: null, closedById: null } });
      await tx.callEvent.create({ data: { classroomId: params.classroomId, date: day, action: "reopened", justification: body.justification, actorId: scope.actor.userId } });
      await tx.auditLog.create({ data: { actorId: scope.actor.userId, editionId: params.editionId, action: "attendance.reopened", targetId: params.classroomId } });
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/staff", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "staff:read", false);
    if (!scope) return;
    const date = dateWithin(scope.edition, readInput(z.object({ date: isoDateSchema }).strict(), request.query).date);
    const day = new Date(`${date}T00:00:00.000Z`);
    const [roster, marks] = await Promise.all([
      rosterDaEdicao(db, editionId),
      db.staffAttendance.findMany({ where: { editionId, date: day }, select: { volunteerId: true, status: true } }),
    ]);
    const situacao = new Map(marks.map((mark) => [mark.volunteerId, mark.status]));
    const people = roster.filter((item) => destinoVisivel(scope, "staff:read", item)).map((item) => {
      const status = situacao.get(item.volunteerId);
      return {
        volunteerId: item.volunteerId, name: item.name, role: item.role, team: item.teamName, classroom: item.classroomName,
        status: status === "PRESENT" || status === "ABSENT" ? status : null,
      };
    });
    const presentes = new Set(people.filter((person) => person.status === "PRESENT").map((person) => person.volunteerId));
    const marcadas = new Set(people.filter((person) => person.status).map((person) => person.volunteerId));
    const pessoas = new Set(people.map((person) => person.volunteerId));
    return { date, present: presentes.size, unmarked: [...pessoas].filter((id) => !marcadas.has(id)).length, people };
  });

  app.put("/api/v1/editions/:editionId/staff", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "staff:write", true);
    if (!scope) return;
    const body = readInput(marksSchema, request.body);
    const date = await assertRecordableCallDate(db, scope.edition, body.date);
    const day = new Date(`${date}T00:00:00.000Z`);
    const roster = await rosterDaEdicao(db, editionId);
    await db.$transaction(async (tx) => {
      for (const mark of body.marks) {
        if (!mark.volunteerId) throw new HttpError(400, "Informe a pessoa da equipe.");
        const autorizados = roster.filter((item) => item.volunteerId === mark.volunteerId && destinoVisivel(scope, "staff:write", item));
        if (!autorizados.length || !podeRegistrarPessoa(scope, "staff:write", roster, mark.volunteerId)) throw new HttpError(403, "A pessoa indicada está fora da sua equipe.");
        const referencia = autorizados.length === 1 ? autorizados[0] : null;
        await tx.staffAttendance.upsert({
          where: { editionId_volunteerId_date: { editionId, volunteerId: mark.volunteerId, date: day } },
          create: { editionId, volunteerId: mark.volunteerId, date: day, status: mark.status, teamId: referencia?.teamId ?? null, classroomId: referencia?.classroomId ?? null, markedById: scope.actor.userId },
          update: { status: mark.status, markedById: scope.actor.userId },
        });
        await tx.staffAttendanceChange.create({ data: { editionId, volunteerId: mark.volunteerId, date: day, status: mark.status, actorId: scope.actor.userId } });
      }
    });
    return reply.code(204).send();
  });

  app.put("/api/v1/editions/:editionId/visitors", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "visitors:write", true);
    if (!scope) return;
    const body = readInput(visitorSchema, request.body);
    const date = await assertRecordableCallDate(db, scope.edition, body.date);
    await db.visitorDay.upsert({
      where: { editionId_date: { editionId, date: new Date(`${date}T00:00:00.000Z`) } },
      create: { editionId, date: new Date(`${date}T00:00:00.000Z`), count: body.count, recordedById: scope.actor.userId },
      update: { count: body.count, recordedById: scope.actor.userId },
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/kitchen", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "kitchen:read", false);
    if (!scope) return;
    const date = dateWithin(scope.edition, readInput(z.object({ date: isoDateSchema }).strict(), request.query).date);
    const operatingDays = await operatingDaySet(db, editionId);
    assertOperationalEditionDay(date, operatingDays, "Cadastre os dias oficiais de funcionamento antes de consultar a cozinha.");
    const day = new Date(`${date}T00:00:00.000Z`);
    const [calls, roster, marks, visitors, menu] = await Promise.all([
      callState(db, editionId, date),
      rosterDaEdicao(db, editionId),
      db.staffAttendance.findMany({ where: { editionId, date: day }, select: { volunteerId: true, status: true } }),
      db.visitorDay.findUnique({ where: { editionId_date: { editionId, date: day } }, select: { count: true } }),
      db.dailyMenu.findUnique({ where: { editionId_date: { editionId, date: day } }, select: { breakfast: true, lunch: true, afternoonSnack: true } }),
    ]);
    const presentIds = new Set(calls.flatMap((call) => call.children.filter((child) => child.status === "PRESENT").map((child) => child.enrollmentId)));
    const enrollments = presentIds.size ? await db.enrollment.findMany({
      where: { id: { in: [...presentIds] } },
      select: { id: true, classroom: { select: { name: true } }, child: { select: { id: true, fullName: true, restrictions: {
        where: { removedAt: null, scope: { in: ["DIETARY", "FOOD_ALLERGY"] } },
        select: { id: true, scope: true, notes: true, originalText: true, correctedText: true, termId: true, term: { select: { label: true } } },
      } } } },
    }) : [];
    const view = kitchenView(enrollments.map((enrollment) => ({
      id: enrollment.child.id, name: enrollment.child.fullName, classroom: enrollment.classroom?.name ?? "Sem turma", present: true,
      restrictions: enrollment.child.restrictions.map((restriction) => ({
        key: restriction.termId ? `term:${restriction.termId}` : `custom:${restriction.scope}:${(restriction.correctedText ?? restriction.originalText ?? "").toLocaleLowerCase("pt-BR")}`,
        label: restriction.term?.label ?? restriction.correctedText ?? restriction.originalText ?? "Restrição",
        notes: restriction.notes,
      })),
    })));
    const presenca = resumirPresenca(roster, marks);
    const staffPresent = presenca.staffPresent;
    const staffUnmarked = presenca.staffUnmarked;
    const childrenPartial = calls.some((call) => !call.complete);
    const staffPartial = staffUnmarked > 0;
    const visitorCount = visitors?.count ?? null;
    return {
      date, edition: { name: scope.edition.name, year: scope.edition.year }, menu,
      headcount: {
        childrenPresent: calls.reduce((total, call) => total + call.present, 0),
        childrenPartial, staffPresent, staffPartial, visitors: visitorCount,
        consolidated: !childrenPartial && !staffPartial && visitorCount !== null ? calls.reduce((total, call) => total + call.present, 0) + staffPresent + visitorCount : null,
      },
      calls: calls.map(({ children: _children, events: _events, ...call }) => call),
      restrictionSummary: view.summary, distinctChildrenWithRestrictions: view.distinctChildren,
      classrooms: view.classrooms.map((classroom) => ({ name: classroom.name, cards: classroom.cards.map((card) => ({ name: card.name, restrictions: card.restrictions })) })),
    };
  });

  app.put("/api/v1/editions/:editionId/menu", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "menu:write", true);
    if (!scope) return;
    const body = readInput(menuSchema.extend({ date: isoDateSchema }), request.body);
    const date = dateWithin(scope.edition, body.date);
    const operatingDays = await operatingDaySet(db, editionId);
    assertOperationalEditionDay(date, operatingDays, "Cadastre os dias oficiais de funcionamento antes de registrar o cardápio.");
    await db.dailyMenu.upsert({
      where: { editionId_date: { editionId, date: new Date(`${date}T00:00:00.000Z`) } },
      create: { editionId, date: new Date(`${date}T00:00:00.000Z`), breakfast: body.breakfast, lunch: body.lunch, afternoonSnack: body.afternoonSnack, updatedById: scope.actor.userId },
      update: { breakfast: body.breakfast, lunch: body.lunch, afternoonSnack: body.afternoonSnack, updatedById: scope.actor.userId },
    });
    return reply.code(204).send();
  });

  app.get("/api/v1/editions/:editionId/close-preview", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "edition:close", false);
    if (!scope) return;
    const [activeAccesses, classrooms, teams] = await Promise.all([
      db.editionAccess.count({ where: { editionId, active: true } }),
      db.classroom.count({ where: { editionId } }),
      db.team.count({ where: { editionId } }),
    ]);
    return {
      name: scope.edition.name,
      year: scope.edition.year,
      activeAccesses,
      classrooms,
      teams,
      warnings: await closeWarnings(db, scope, agora()),
    };
  });

  app.post("/api/v1/editions/:editionId/close", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEdition(request, reply, editionId, "edition:close", true);
    if (!scope) return;
    if (scope.edition.status !== "ACTIVE") throw new HttpError(409, scope.edition.status === "CLOSED" ? "Esta edição já está encerrada e não pode ser reaberta." : "Ative a edição antes de encerrá-la.");
    readInput(closeEditionSchema, request.body);
    const warnings = await closeWarnings(db, scope, agora());
    const momento = agora();
    const resultado = await db.$transaction(async (tx) => {
      const bloqueada = await tx.$queryRaw<Array<{ status: string }>>`
        SELECT status::text AS status FROM colonia.editions WHERE id = ${editionId}::uuid FOR UPDATE`;
      if (bloqueada[0]?.status !== "ACTIVE") throw new HttpError(409, "Esta edição já está encerrada e não pode ser reaberta.");
      const closed = await tx.edition.updateMany({
        where: { id: editionId, status: "ACTIVE" },
        data: { status: "CLOSED", closedAt: momento, closedById: scope.actor.userId, closeJustification: "Encerramento confirmado." },
      });
      if (!closed.count) throw new HttpError(409, "Esta edição já está encerrada e não pode ser reaberta.");
      const revogados = await tx.editionAccess.updateMany({
        where: { editionId, active: true },
        data: { active: false, revokedAt: momento },
      });
      await tx.auditLog.create({
        data: {
          actorId: scope.actor.userId,
          editionId,
          action: "edition.closed",
          details: { revokedAccesses: revogados.count },
        },
      });
      if (relogio.beforeEditionCloseCommit) await relogio.beforeEditionCloseCommit();
      return { revokedAccesses: revogados.count };
    });
    return { closed: true, revokedAccesses: resultado.revokedAccesses, warnings };
  });

  void defaultOperationalDay;
  void todayInSaoPaulo;
  void ageOn;
}

async function closeWarnings(db: PrismaClient, scope: Scope, hoje = new Date()) {
  const warnings: string[] = [];
  const [tasks, occurrences] = await Promise.all([
    db.task.count({ where: { editionId: scope.edition.id, status: { in: ["PENDING_APPROVAL", "READY"] } } }),
    allows(scope, "occurrences:read")
      ? db.occurrence.count({
        where: {
          status: "OPEN",
          enrollment: { editionId: scope.edition.id, ...classroomClause(scope, "occurrences:read", "classroomId") },
        },
      })
      : Promise.resolve(0),
  ]);
  if (tasks) warnings.push(`${tasks} tarefa(s) ainda não concluída(s) ou cancelada(s).`);
  if (occurrences) warnings.push(`${occurrences} ocorrência(s) em aberto.`);
  const today = todayInSaoPaulo(hoje);
  const operating = await operatingDaySet(db, scope.edition.id);
  const days = (operating.length > 0 ? operating : eachDate(isoDate(scope.edition.startDate), isoDate(scope.edition.endDate))).filter(isOperationalDate);
  for (const date of days) {
    if (date > today) continue;
    const calls = await callState(db, scope.edition.id, date);
    if (calls.some((call) => !call.complete)) warnings.push(`A chamada de ${date.split("-").reverse().join("/")} está incompleta.`);
  }
  return warnings;
}
