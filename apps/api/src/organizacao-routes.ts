import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  activationSchema,
  ageGroupFromRange,
  ageOn,
  classroomInputSchema,
  findOverlappingClassroom,
  incompatibleAges,
  isFinanceTeamName,
  isoDate,
  linkedEnrollmentStatuses,
  occupyingEnrollmentStatuses,
  rosterByDestination,
  rotuloFaixaIdade,
  teamInputSchema,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess } from "./access.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

const editionParams = z.object({ editionId: z.uuid() });
const classroomParams = z.object({ editionId: z.uuid(), classroomId: z.uuid() });
const teamParams = z.object({ editionId: z.uuid(), teamId: z.uuid() });

function nomeRepetido(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function juntar(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function textoVinculo(total: number, singular: string, plural: string) {
  return total > 0 ? `${total} ${total === 1 ? singular : plural}` : null;
}

async function travarEdicao(tx: Tx, editionId: string) {
  await tx.$queryRaw`SELECT id FROM colonia.editions WHERE id = ${editionId}::uuid FOR UPDATE`;
}

async function idadesVinculadas(tx: Tx, editionId: string, classroomId: string, reference: Date) {
  const rows = await tx.enrollment.findMany({
    where: { editionId, classroomId, status: { in: [...linkedEnrollmentStatuses] } },
    select: { child: { select: { birthDate: true } } },
  });
  const referencia = isoDate(reference);
  return rows.map((row) => ageOn(isoDate(row.child.birthDate), referencia));
}

async function ocupacao(tx: Tx, editionId: string, classroomId: string) {
  return tx.enrollment.count({
    where: { editionId, classroomId, status: { in: [...occupyingEnrollmentStatuses] } },
  });
}

function mensagemExclusao(tipo: "turma" | "equipe", partes: Array<string | null>) {
  const presentes = partes.filter((parte): parte is string => Boolean(parte));
  if (!presentes.length) return null;
  const registro = tipo === "turma" ? "turma" : "equipe";
  return `Não é possível excluir esta ${registro}. Ela possui ${juntar(presentes)}.`;
}

async function dependenciasTurma(tx: Tx, editionId: string, classroomId: string) {
  const [matriculas, atribuicoes, chamadas, atividades, apresentacoes, tarefas, presencas, diarios, permissoes, participacoes] = await Promise.all([
    tx.enrollment.count({ where: { editionId, classroomId } }),
    tx.editionAssignment.count({ where: { editionId, classroomId } }),
    tx.attendanceCall.count({ where: { editionId, classroomId } }),
    tx.activityClassroom.count({ where: { editionId, classroomId } }),
    tx.presentationAssignment.count({ where: { editionId, classroomId } }),
    tx.task.count({ where: { editionId, targetClassroomId: classroomId } }),
    tx.staffAttendance.count({ where: { editionId, classroomId } }),
    tx.classroomDiaryEntry.count({ where: { editionId, classroomId } }),
    tx.editionPermissionClassroom.count({ where: { classroomId } }),
    tx.participation.count({ where: { editionId, classroomId } }),
  ]);
  return mensagemExclusao("turma", [
    textoVinculo(matriculas, "matrícula", "matrículas"),
    textoVinculo(atribuicoes, "atribuição", "atribuições"),
    textoVinculo(chamadas, "chamada", "chamadas"),
    textoVinculo(atividades, "atividade", "atividades"),
    textoVinculo(apresentacoes, "apresentação", "apresentações"),
    textoVinculo(tarefas, "tarefa", "tarefas"),
    textoVinculo(presencas, "presença", "presenças"),
    textoVinculo(diarios, "relato de diário", "relatos de diário"),
    textoVinculo(permissoes, "permissão", "permissões"),
    textoVinculo(participacoes, "participação", "participações"),
  ]);
}

async function dependenciasEquipe(tx: Tx, editionId: string, teamId: string) {
  const [atribuicoes, presencas, atividades, tarefas, permissoes, participacoes] = await Promise.all([
    tx.editionAssignment.count({ where: { editionId, teamId } }),
    tx.staffAttendance.count({ where: { editionId, teamId } }),
    tx.activity.count({ where: { editionId, teamId } }),
    tx.task.count({ where: { editionId, targetTeamId: teamId } }),
    tx.editionPermissionTeam.count({ where: { teamId } }),
    tx.participation.count({ where: { editionId, teamId } }),
  ]);
  return mensagemExclusao("equipe", [
    textoVinculo(atribuicoes, "atribuição", "atribuições"),
    textoVinculo(presencas, "presença", "presenças"),
    textoVinculo(atividades, "atividade", "atividades"),
    textoVinculo(tarefas, "tarefa", "tarefas"),
    textoVinculo(permissoes, "permissão", "permissões"),
    textoVinculo(participacoes, "participação", "participações"),
  ]);
}

export function registerOrganization(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/editions/:editionId/organization", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, ["editions:read", "access:manage"], false);
    if (!scope) return;
    const [classrooms, teams, inactiveClassrooms, inactiveTeams, counts, members, participations] = await Promise.all([
      db.classroom.findMany({
        where: { editionId, active: true },
        select: { id: true, name: true, minAge: true, maxAge: true, ageGroup: true, capacity: true, active: true },
        orderBy: [{ minAge: "asc" }, { name: "asc" }],
      }),
      db.team.findMany({
        where: { editionId, active: true },
        select: { id: true, name: true, active: true },
        orderBy: { name: "asc" },
      }),
      db.classroom.findMany({
        where: { editionId, active: false },
        select: { id: true, name: true, minAge: true, maxAge: true },
        orderBy: [{ minAge: "asc" }, { name: "asc" }],
      }),
      db.team.findMany({
        where: { editionId, active: false },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      db.enrollment.groupBy({
        by: ["classroomId", "status"],
        where: { editionId, classroomId: { not: null }, status: { in: [...linkedEnrollmentStatuses] } },
        _count: true,
      }),
      // A contagem ainda une o vínculo antigo para o histórico não sumir antes da etapa 5.
      // Coordenador e lista saem só das participações. A ocupação da turma continua sendo de crianças.
      db.$queryRaw<Array<{ team_id: string; total: number }>>`
        SELECT destino.team_id, COUNT(DISTINCT destino.volunteer_id)::int AS total
        FROM (
          SELECT team_id, volunteer_id
          FROM colonia.edition_assignments
          WHERE edition_id = ${editionId}::uuid AND active = true AND team_id IS NOT NULL
          UNION
          SELECT team_id, volunteer_id
          FROM colonia.participations
          WHERE edition_id = ${editionId}::uuid AND active = true AND team_id IS NOT NULL
        ) AS destino
        GROUP BY destino.team_id
      `,
      db.participation.findMany({
        where: { editionId, active: true },
        select: {
          id: true,
          editionId: true,
          volunteerId: true,
          participationFunction: true,
          classroomId: true,
          teamId: true,
          active: true,
          volunteer: { select: { fullName: true } },
        },
      }),
    ]);
    const total = (classroomId: string, status: string) => counts.find((item) => item.classroomId === classroomId && item.status === status)?._count ?? 0;
    const membros = new Map(members.map((item) => [item.team_id, item.total]));
    const listas = rosterByDestination(editionId, participations.map((row) => ({
      id: row.id,
      editionId: row.editionId,
      volunteerId: row.volunteerId,
      volunteerName: row.volunteer.fullName,
      participationFunction: row.participationFunction,
      classroomId: row.classroomId,
      teamId: row.teamId,
      active: row.active,
    })));
    const distribuicaoDe = (kind: "classroom" | "team", id: string) => {
      const grupo = listas.find((item) => item.kind === kind && item.id === id);
      return {
        coordinator: grupo?.coordinator ? { volunteerId: grupo.coordinator.volunteerId, fullName: grupo.coordinator.fullName } : null,
        roster: (grupo?.roster ?? []).map((membro) => ({
          volunteerId: membro.volunteerId,
          fullName: membro.fullName,
          participationFunction: membro.participationFunction,
        })),
      };
    };
    return {
      classrooms: classrooms.map((classroom) => {
        const confirmed = total(classroom.id, "CONFIRMED");
        const reserved = total(classroom.id, "RESERVED");
        return {
          ...classroom,
          confirmed,
          reserved,
          waitlisted: total(classroom.id, "WAITLISTED"),
          occupied: confirmed + reserved,
          ...distribuicaoDe("classroom", classroom.id),
        };
      }),
      teams: teams.map((team) => ({ ...team, members: Number(membros.get(team.id) ?? 0), ...distribuicaoDe("team", team.id) })),
      inactiveClassrooms,
      inactiveTeams,
    };
  });

  app.post("/api/v1/editions/:editionId/classrooms", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(classroomInputSchema, request.body);
    try {
      const created = await db.$transaction(async (tx) => {
        await travarEdicao(tx, editionId);
        const salas = await tx.classroom.findMany({
          where: { editionId, active: true },
          select: { id: true, name: true, minAge: true, maxAge: true, active: true },
        });
        const coincidencia = findOverlappingClassroom(input, salas);
        if (coincidencia) {
          throw new HttpError(409, `A faixa ${rotuloFaixaIdade(input.minAge, input.maxAge)} coincide com a turma ${coincidencia.name}.`);
        }
        const classroom = await tx.classroom.create({
          data: {
            editionId,
            name: input.name,
            minAge: input.minAge,
            maxAge: input.maxAge,
            ageGroup: ageGroupFromRange(input.minAge, input.maxAge),
            capacity: input.capacity,
            active: true,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId,
            action: "classroom.created",
            targetId: classroom.id,
            details: { name: input.name, minAge: input.minAge, maxAge: input.maxAge, capacity: input.capacity },
          },
        });
        return classroom;
      });
      return reply.code(201).send({ id: created.id });
    } catch (error) {
      if (nomeRepetido(error)) throw new HttpError(409, "Já existe uma turma com este nome nesta edição.");
      throw error;
    }
  });

  app.patch("/api/v1/editions/:editionId/classrooms/:classroomId", async (request, reply) => {
    const params = readInput(classroomParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(classroomInputSchema, request.body);
    try {
      await db.$transaction(async (tx) => {
        await travarEdicao(tx, params.editionId);
        const atual = await tx.classroom.findFirst({ where: { id: params.classroomId, editionId: params.editionId } });
        if (!atual) throw new HttpError(404, "Turma não encontrada.");
        const usadas = await ocupacao(tx, params.editionId, atual.id);
        if (input.capacity < usadas) {
          throw new HttpError(409, `A capacidade não pode ser menor que as ${usadas} vagas já ocupadas.`);
        }
        const idades = await idadesVinculadas(tx, params.editionId, atual.id, scope.edition.ageReferenceDate);
        const fora = incompatibleAges(idades, input.minAge, input.maxAge);
        if (fora.length) {
          throw new HttpError(409, fora.length === 1
            ? "Há 1 matrícula vigente fora da nova faixa etária. Nenhuma matrícula foi movida."
            : `Há ${fora.length} matrículas vigentes fora da nova faixa etária. Nenhuma matrícula foi movida.`);
        }
        if (atual.active) {
          const salas = await tx.classroom.findMany({
            where: { editionId: params.editionId, active: true },
            select: { id: true, name: true, minAge: true, maxAge: true, active: true },
          });
          const coincidencia = findOverlappingClassroom({ ...input, id: atual.id }, salas);
          if (coincidencia) {
            throw new HttpError(409, `A faixa ${rotuloFaixaIdade(input.minAge, input.maxAge)} coincide com a turma ${coincidencia.name}.`);
          }
        }
        await tx.classroom.update({
          where: { id: atual.id },
          data: {
            name: input.name,
            minAge: input.minAge,
            maxAge: input.maxAge,
            ageGroup: ageGroupFromRange(input.minAge, input.maxAge),
            capacity: input.capacity,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId: params.editionId,
            action: "classroom.updated",
            targetId: atual.id,
            details: {
              before: { name: atual.name, minAge: atual.minAge, maxAge: atual.maxAge, capacity: atual.capacity },
              after: { name: input.name, minAge: input.minAge, maxAge: input.maxAge, capacity: input.capacity },
            },
          },
        });
      });
      return reply.code(200).send({ id: params.classroomId });
    } catch (error) {
      if (nomeRepetido(error)) throw new HttpError(409, "Já existe uma turma com este nome nesta edição.");
      throw error;
    }
  });

  app.post("/api/v1/editions/:editionId/classrooms/:classroomId/activation", async (request, reply) => {
    const params = readInput(classroomParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(activationSchema, request.body);
    await db.$transaction(async (tx) => {
      await travarEdicao(tx, params.editionId);
      const atual = await tx.classroom.findFirst({ where: { id: params.classroomId, editionId: params.editionId } });
      if (!atual) throw new HttpError(404, "Turma não encontrada.");
      if (atual.active === input.active) return;
      if (input.active) {
        if (atual.minAge == null || atual.maxAge == null) throw new HttpError(409, "Informe a faixa etária antes de reativar a turma.");
        const salas = await tx.classroom.findMany({
          where: { editionId: params.editionId, active: true },
          select: { id: true, name: true, minAge: true, maxAge: true, active: true },
        });
        const coincidencia = findOverlappingClassroom({ id: atual.id, minAge: atual.minAge, maxAge: atual.maxAge }, salas);
        if (coincidencia) {
          throw new HttpError(409, `A faixa ${rotuloFaixaIdade(atual.minAge, atual.maxAge)} coincide com a turma ${coincidencia.name}.`);
        }
        const usadas = await ocupacao(tx, params.editionId, atual.id);
        if (atual.capacity < usadas) throw new HttpError(409, `A capacidade não pode ser menor que as ${usadas} vagas já ocupadas.`);
        const idades = await idadesVinculadas(tx, params.editionId, atual.id, scope.edition.ageReferenceDate);
        if (incompatibleAges(idades, atual.minAge, atual.maxAge).length) {
          throw new HttpError(409, "Há matrículas vigentes fora da faixa desta turma. Nenhuma matrícula foi movida.");
        }
      }
      await tx.classroom.update({ where: { id: atual.id }, data: { active: input.active } });
      await tx.auditLog.create({
        data: {
          actorId: scope.actor.userId,
          editionId: params.editionId,
          action: input.active ? "classroom.reactivated" : "classroom.deactivated",
          targetId: atual.id,
          details: { name: atual.name },
        },
      });
    });
    return reply.code(200).send({ id: params.classroomId, active: input.active });
  });

  app.delete("/api/v1/editions/:editionId/classrooms/:classroomId", async (request, reply) => {
    const params = readInput(classroomParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    await db.$transaction(async (tx) => {
      await travarEdicao(tx, params.editionId);
      const atual = await tx.classroom.findFirst({ where: { id: params.classroomId, editionId: params.editionId }, select: { id: true, name: true } });
      if (!atual) throw new HttpError(404, "Turma não encontrada.");
      const motivo = await dependenciasTurma(tx, params.editionId, atual.id);
      if (motivo) throw new HttpError(409, motivo);
      await tx.classroom.delete({ where: { id: atual.id } });
      await tx.auditLog.create({
        data: { actorId: scope.actor.userId, editionId: params.editionId, action: "classroom.deleted", targetId: atual.id, details: { name: atual.name } },
      });
    });
    return reply.code(204).send();
  });

  app.post("/api/v1/editions/:editionId/teams", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(teamInputSchema, request.body);
    if (isFinanceTeamName(input.name)) throw new HttpError(409, "Financeiro é um módulo do sistema e não é uma equipe operacional.");
    try {
      const created = await db.$transaction(async (tx) => {
        await travarEdicao(tx, editionId);
        const team = await tx.team.create({ data: { editionId, name: input.name, active: true } });
        await tx.auditLog.create({
          data: { actorId: scope.actor.userId, editionId, action: "team.created", targetId: team.id, details: { name: input.name } },
        });
        return team;
      });
      return reply.code(201).send({ id: created.id });
    } catch (error) {
      if (nomeRepetido(error)) throw new HttpError(409, "Já existe uma equipe com este nome nesta edição.");
      throw error;
    }
  });

  app.patch("/api/v1/editions/:editionId/teams/:teamId", async (request, reply) => {
    const params = readInput(teamParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(teamInputSchema, request.body);
    if (isFinanceTeamName(input.name)) throw new HttpError(409, "Financeiro é um módulo do sistema e não é uma equipe operacional.");
    try {
      await db.$transaction(async (tx) => {
        await travarEdicao(tx, params.editionId);
        const atual = await tx.team.findFirst({ where: { id: params.teamId, editionId: params.editionId } });
        if (!atual) throw new HttpError(404, "Equipe não encontrada.");
        await tx.team.update({ where: { id: atual.id }, data: { name: input.name } });
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId: params.editionId,
            action: "team.updated",
            targetId: atual.id,
            details: { before: { name: atual.name }, after: { name: input.name } },
          },
        });
      });
      return reply.code(200).send({ id: params.teamId });
    } catch (error) {
      if (nomeRepetido(error)) throw new HttpError(409, "Já existe uma equipe com este nome nesta edição.");
      throw error;
    }
  });

  app.post("/api/v1/editions/:editionId/teams/:teamId/activation", async (request, reply) => {
    const params = readInput(teamParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(activationSchema, request.body);
    await db.$transaction(async (tx) => {
      await travarEdicao(tx, params.editionId);
      const atual = await tx.team.findFirst({ where: { id: params.teamId, editionId: params.editionId } });
      if (!atual) throw new HttpError(404, "Equipe não encontrada.");
      if (atual.active === input.active) return;
      if (input.active && isFinanceTeamName(atual.name)) {
        throw new HttpError(409, "Financeiro é um módulo do sistema e não volta a ser uma equipe operacional.");
      }
      await tx.team.update({ where: { id: atual.id }, data: { active: input.active } });
      await tx.auditLog.create({
        data: {
          actorId: scope.actor.userId,
          editionId: params.editionId,
          action: input.active ? "team.reactivated" : "team.deactivated",
          targetId: atual.id,
          details: { name: atual.name },
        },
      });
    });
    return reply.code(200).send({ id: params.teamId, active: input.active });
  });

  app.delete("/api/v1/editions/:editionId/teams/:teamId", async (request, reply) => {
    const params = readInput(teamParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    await db.$transaction(async (tx) => {
      await travarEdicao(tx, params.editionId);
      const atual = await tx.team.findFirst({ where: { id: params.teamId, editionId: params.editionId }, select: { id: true, name: true } });
      if (!atual) throw new HttpError(404, "Equipe não encontrada.");
      const motivo = await dependenciasEquipe(tx, params.editionId, atual.id);
      if (motivo) throw new HttpError(409, motivo);
      await tx.team.delete({ where: { id: atual.id } });
      await tx.auditLog.create({
        data: { actorId: scope.actor.userId, editionId: params.editionId, action: "team.deleted", targetId: atual.id, details: { name: atual.name } },
      });
    });
    return reply.code(204).send();
  });
}
