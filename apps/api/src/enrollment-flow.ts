import { ageOn, bandForAge, enrollmentAgeMessage, isoDate } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { HttpError } from "./http.js";

type Database = PrismaClient;
type Tx = Parameters<Parameters<Database["$transaction"]>[0]>[0];

async function lockClassroom(tx: Tx, editionId: string, classroomId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string; capacity: number; min_age: number | null; max_age: number | null }>>`
    SELECT id, capacity, min_age, max_age
    FROM colonia.classrooms
    WHERE id = ${classroomId}::uuid AND edition_id = ${editionId}::uuid
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

function fitsAge(birthDate: Date, referenceDate: Date, minAge: number | null, maxAge: number | null) {
  if (minAge == null || maxAge == null) return true;
  const age = ageOn(isoDate(birthDate), isoDate(referenceDate));
  if (age < minAge || age > maxAge) {
    throw new HttpError(409, enrollmentAgeMessage(age) ?? "A idade na data da edição não corresponde a esta turma.");
  }
}

async function queueHead(tx: Tx, editionId: string, classroomId: string, referenceDate: Date, room: { min_age: number | null; max_age: number | null }) {
  const rows = await tx.enrollment.findMany({
    where: { editionId, status: "WAITLISTED", OR: [{ classroomId }, { classroomId: null }] },
    orderBy: [{ registeredAt: "asc" }, { id: "asc" }],
    include: { child: { select: { birthDate: true } } },
  });
  return rows.filter((row) => {
    const inRoom = row.classroomId === classroomId || row.classroomId == null;
    if (!inRoom) return false;
    if (room.min_age == null || room.max_age == null) return true;
    const age = ageOn(isoDate(row.child.birthDate), isoDate(referenceDate));
    return age >= room.min_age && age <= room.max_age;
  })[0] ?? null;
}

export async function resolveEnrollment(db: Database, input: {
  action: "offer" | "accept" | "refuse" | "confirm";
  editionId: string;
  enrollmentId: string;
  actorId: string;
  classroomId?: string;
}) {
  await db.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.findFirst({
      where: { id: input.enrollmentId, editionId: input.editionId },
      include: { child: { select: { birthDate: true } }, edition: { select: { status: true, ageReferenceDate: true } } },
    });
    if (!enrollment) throw new HttpError(404, "Inscrição não encontrada.");
    if (enrollment.edition.status === "CLOSED") throw new HttpError(409, "Esta edição está encerrada e não pode ser alterada.");
    const classroomId = enrollment.classroomId ?? input.classroomId;
    if (!classroomId) throw new HttpError(409, "Defina a turma antes de resolver a vaga.");
    if (enrollment.classroomId && input.classroomId && enrollment.classroomId !== input.classroomId) {
      throw new HttpError(409, "A criança já está vinculada a outra turma.");
    }
    const room = await lockClassroom(tx, input.editionId, classroomId);
    if (!room) throw new HttpError(404, "Turma não encontrada.");
    const current = await tx.enrollment.findFirst({ where: { id: enrollment.id }, select: { status: true, classroomId: true } });
    if (!current) throw new HttpError(404, "Inscrição não encontrada.");
    enrollment.status = current.status;
    fitsAge(enrollment.child.birthDate, enrollment.edition.ageReferenceDate, room.min_age, room.max_age);
    const occupied = () => tx.enrollment.count({
      where: { editionId: input.editionId, classroomId, status: { in: ["CONFIRMED", "RESERVED"] } },
    });
    const stamp = { resolvedAt: new Date(), resolvedById: input.actorId, classroomId };

    if (input.action === "offer") {
      if (enrollment.status === "RESERVED") return;
      if (enrollment.status !== "WAITLISTED") throw new HttpError(409, "Esta inscrição não está aguardando vaga.");
      const head = await queueHead(tx, input.editionId, classroomId, enrollment.edition.ageReferenceDate, room);
      if (head?.id !== enrollment.id) throw new HttpError(409, "A vaga deve ser oferecida à primeira criança da fila desta turma.");
      if (await occupied() >= room.capacity) throw new HttpError(409, "Não há vaga disponível nesta turma.");
      const updated = await tx.enrollment.updateMany({ where: { id: enrollment.id, editionId: input.editionId, status: "WAITLISTED" }, data: { ...stamp, status: "RESERVED" } });
      if (!updated.count) throw new HttpError(409, "A inscrição foi atualizada ao mesmo tempo. Atualize a lista.");
      await tx.auditLog.create({ data: { actorId: input.actorId, editionId: input.editionId, action: "enrollment.offered", targetId: enrollment.id } });
      return;
    }

    if (input.action === "refuse") {
      if (enrollment.status === "CANCELLED") return;
      if (enrollment.status !== "RESERVED") throw new HttpError(409, "Somente uma vaga reservada pode ser recusada.");
      const updated = await tx.enrollment.updateMany({ where: { id: enrollment.id, editionId: input.editionId, status: "RESERVED" }, data: { ...stamp, status: "CANCELLED" } });
      if (!updated.count) throw new HttpError(409, "A inscrição foi atualizada ao mesmo tempo. Atualize a lista.");
      await tx.auditLog.create({ data: { actorId: input.actorId, editionId: input.editionId, action: "enrollment.refused", targetId: enrollment.id } });
      return;
    }

    if (enrollment.status === "CONFIRMED") return;
    if (enrollment.status === "RESERVED" || input.action === "accept") {
      if (enrollment.status !== "RESERVED") throw new HttpError(409, "A confirmação desta reserva não está disponível.");
      const updated = await tx.enrollment.updateMany({ where: { id: enrollment.id, editionId: input.editionId, status: "RESERVED" }, data: { ...stamp, status: "CONFIRMED" } });
      if (!updated.count) {
        const current = await tx.enrollment.findUnique({ where: { id: enrollment.id }, select: { status: true } });
        if (current?.status === "CONFIRMED") return;
        throw new HttpError(409, "A inscrição foi atualizada ao mesmo tempo. Atualize a lista.");
      }
      await tx.auditLog.create({ data: { actorId: input.actorId, editionId: input.editionId, action: "enrollment.accepted", targetId: enrollment.id } });
      return;
    }

    if (enrollment.status !== "WAITLISTED") throw new HttpError(409, "Esta inscrição não pode ser confirmada.");
    const head = await queueHead(tx, input.editionId, classroomId, enrollment.edition.ageReferenceDate, room);
    if (head?.id !== enrollment.id) throw new HttpError(409, "A vaga deve ser confirmada para a primeira criança da fila desta turma.");
    if (await occupied() >= room.capacity) throw new HttpError(409, "Não há vaga disponível nesta turma.");
    const updated = await tx.enrollment.updateMany({ where: { id: enrollment.id, editionId: input.editionId, status: "WAITLISTED" }, data: { ...stamp, status: "CONFIRMED" } });
    if (!updated.count) throw new HttpError(409, "A inscrição foi atualizada ao mesmo tempo. Atualize a lista.");
    await tx.auditLog.create({ data: { actorId: input.actorId, editionId: input.editionId, action: "enrollment.confirmed", targetId: enrollment.id } });
  });
}

export async function confirmChildEnrollment(db: Database, input: {
  editionId: string;
  childId: string;
  actorId: string;
}) {
  const enrollment = await db.enrollment.findUnique({
    where: { editionId_childId: { editionId: input.editionId, childId: input.childId } },
    include: {
      child: { select: { birthDate: true } },
      edition: { select: { status: true, ageReferenceDate: true } },
      classroom: { select: { id: true, ageGroup: true } },
    },
  });
  if (!enrollment) throw new HttpError(404, "Esta criança não está matriculada nesta edição.");
  if (enrollment.edition.status === "CLOSED") throw new HttpError(409, "Esta edição está encerrada e não pode ser alterada.");
  if (enrollment.status === "CONFIRMED") return;
  if (enrollment.status !== "WAITLISTED") throw new HttpError(409, "Esta inscrição não pode ser confirmada.");

  const age = ageOn(isoDate(enrollment.child.birthDate), isoDate(enrollment.edition.ageReferenceDate));
  const blocked = enrollmentAgeMessage(age);
  if (blocked) throw new HttpError(409, blocked);
  const band = bandForAge(age);
  if (!band) throw new HttpError(409, "Não há turma para esta idade na data da edição.");
  const room = await db.classroom.findFirst({
    where: { editionId: input.editionId, ageGroup: band.ageGroup },
    select: { id: true },
  });
  if (!room) {
    throw new HttpError(409, "Não há turma correspondente a esta idade nesta edição. Configure a turma antes de confirmar a matrícula.");
  }
  if (enrollment.classroomId && enrollment.classroomId !== room.id) {
    throw new HttpError(409, "A turma vinculada não corresponde à idade na data da edição. A matrícula continua aguardando confirmação.");
  }

  await resolveEnrollment(db, {
    action: "confirm",
    editionId: input.editionId,
    enrollmentId: enrollment.id,
    actorId: input.actorId,
    classroomId: enrollment.classroomId ?? room.id,
  });
}

function registroAusente(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2025";
}

/** Remove a criança e os registros que existem só por causa dela. Um responsável compartilhado permanece. */
export async function deleteChild(db: Database, input: {
  editionId: string;
  childId: string;
  actorId: string;
}) {
  const child = await db.child.findUnique({ where: { id: input.childId }, select: { id: true } });
  if (!child) throw new HttpError(404, "Criança não encontrada.");

  try {
    await db.$transaction(async (tx) => {
      const enrollments = await tx.enrollment.findMany({ where: { childId: input.childId }, select: { id: true } });
      const enrollmentIds = enrollments.map((item) => item.id);
      if (enrollmentIds.length) {
        const occurrences = await tx.occurrence.findMany({ where: { enrollmentId: { in: enrollmentIds } }, select: { id: true } });
        const occurrenceIds = occurrences.map((item) => item.id);
        if (occurrenceIds.length) {
          await tx.occurrenceRevision.deleteMany({ where: { occurrenceId: { in: occurrenceIds } } });
          await tx.occurrence.deleteMany({ where: { id: { in: occurrenceIds } } });
        }
        await tx.attendanceChange.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.attendance.deleteMany({ where: { enrollmentId: { in: enrollmentIds } } });
        await tx.enrollment.deleteMany({ where: { id: { in: enrollmentIds }, childId: input.childId } });
      }
      const links = await tx.childGuardian.findMany({ where: { childId: input.childId }, select: { guardianId: true } });
      await tx.childGuardian.deleteMany({ where: { childId: input.childId } });
      for (const link of links) {
        if (!await tx.childGuardian.count({ where: { guardianId: link.guardianId } })) {
          await tx.guardian.delete({ where: { id: link.guardianId } });
        }
      }
      await tx.medication.deleteMany({ where: { childId: input.childId } });
      await tx.childRestriction.deleteMany({ where: { childId: input.childId } });
      await tx.auditLog.create({ data: { actorId: input.actorId, editionId: input.editionId, action: "child.deleted", targetId: input.childId } });
      await tx.child.delete({ where: { id: input.childId } });
    });
  } catch (error) {
    if (registroAusente(error)) throw new HttpError(404, "Criança não encontrada.");
    throw error;
  }
}
