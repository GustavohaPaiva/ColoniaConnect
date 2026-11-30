import { ageOn, enrollmentAgeMessage, isoDate } from "@colonia/shared";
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
