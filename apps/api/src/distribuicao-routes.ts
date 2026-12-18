import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  buildDistributionSnapshot,
  distributionInputSchema,
  isFinanceTeamName,
  participationActivationSchema,
  participationChangeSchema,
  planActivation,
  planDistribution,
  planParticipationChange,
  type ParticipationRecord,
  type PlanoDistribuicao,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess } from "./access.js";
import { aplicarEscritas } from "./distribuicao-aplicacao.js";
import { HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;
type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

const editionParams = z.object({ editionId: z.uuid() });
const participationParams = z.object({ editionId: z.uuid(), participationId: z.uuid() });

function paraRegistro(row: {
  id: string;
  editionId: string;
  volunteerId: string;
  participationFunction: ParticipationRecord["participationFunction"];
  classroomId: string | null;
  teamId: string | null;
  active: boolean;
  volunteer: { fullName: string };
}): ParticipationRecord {
  return {
    id: row.id,
    editionId: row.editionId,
    volunteerId: row.volunteerId,
    volunteerName: row.volunteer.fullName,
    participationFunction: row.participationFunction,
    classroomId: row.classroomId,
    teamId: row.teamId,
    active: row.active,
  };
}

async function travar(tx: Tx, editionId: string) {
  await tx.$queryRaw`SELECT id FROM colonia.editions WHERE id = ${editionId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM colonia.participations WHERE edition_id = ${editionId}::uuid FOR UPDATE`;
}

async function carregar(tx: Tx, editionId: string, volunteerIds: readonly string[]) {
  const [classrooms, teams, participations, volunteers] = await Promise.all([
    tx.classroom.findMany({ where: { editionId }, select: { id: true, name: true, active: true } }),
    tx.team.findMany({ where: { editionId }, select: { id: true, name: true, active: true } }),
    tx.participation.findMany({
      where: { editionId },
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
    tx.volunteer.findMany({
      where: { id: { in: [...volunteerIds] } },
      select: { id: true, fullName: true },
    }),
  ]);
  return {
    destinations: [
      ...classrooms.map((sala) => ({ kind: "classroom" as const, id: sala.id, name: sala.name, active: sala.active, finance: false })),
      ...teams.map((equipe) => ({ kind: "team" as const, id: equipe.id, name: equipe.name, active: equipe.active, finance: isFinanceTeamName(equipe.name) })),
    ],
    participations: participations.map(paraRegistro),
    volunteers,
  };
}

function exigir(plano: PlanoDistribuicao) {
  if (!plano.ok) throw new HttpError(plano.status, plano.message);
  return plano.writes;
}

export function registerDistribution(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/editions/:editionId/distribution", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, ["editions:read", "access:manage"], false);
    if (!scope) return;
    const [volunteers, participations, classrooms, teams] = await Promise.all([
      db.volunteer.findMany({ select: { id: true, fullName: true } }),
      db.participation.findMany({
        where: { editionId },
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
      db.classroom.findMany({ where: { editionId }, select: { id: true, name: true, active: true } }),
      db.team.findMany({ where: { editionId }, select: { id: true, name: true, active: true } }),
    ]);
    return buildDistributionSnapshot({
      editionId,
      volunteers,
      participations: participations.map(paraRegistro),
      classrooms,
      teams,
    });
  });

  app.post("/api/v1/editions/:editionId/distribution", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(distributionInputSchema, request.body);
    const participationIds = await db.$transaction(async (tx) => {
      await travar(tx, editionId);
      const contexto = await carregar(tx, editionId, input.volunteerIds);
      const writes = exigir(planDistribution({
        editionId,
        volunteerIds: input.volunteerIds,
        destination: input.destination,
        participationFunction: input.participationFunction,
        replacement: input.replacement,
      }, contexto));
      const ids = await aplicarEscritas(tx, editionId, writes);
      if (writes.length) {
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId,
            action: "participation.distributed",
            targetId: ids[0] ?? null,
            details: {
              volunteerIds: input.volunteerIds,
              destination: input.destination,
              participationFunction: input.participationFunction,
              replacement: input.replacement ?? null,
              participationIds: ids,
            },
          },
        });
      }
      return ids;
    });
    return reply.code(201).send({ participationIds });
  });

  app.patch("/api/v1/editions/:editionId/participations/:participationId", async (request, reply) => {
    const params = readInput(participationParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(participationChangeSchema, request.body);
    const id = await db.$transaction(async (tx) => {
      await travar(tx, params.editionId);
      const contexto = await carregar(tx, params.editionId, []);
      const antes = contexto.participations.find((row) => row.id === params.participationId) ?? null;
      const writes = exigir(planParticipationChange({
        participationId: params.participationId,
        participationFunction: input.participationFunction,
        destination: input.destination,
        replacement: input.replacement,
      }, contexto));
      const ids = await aplicarEscritas(tx, params.editionId, writes);
      if (writes.length) {
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId: params.editionId,
            action: "participation.updated",
            targetId: params.participationId,
            details: {
              before: antes ? {
                participationFunction: antes.participationFunction,
                classroomId: antes.classroomId,
                teamId: antes.teamId,
                active: antes.active,
              } : null,
              participationFunction: input.participationFunction,
              destination: input.destination,
              replacement: input.replacement ?? null,
              participationIds: ids,
            },
          },
        });
      }
      return params.participationId;
    });
    return { id };
  });

  app.post("/api/v1/editions/:editionId/participations/:participationId/activation", async (request, reply) => {
    const params = readInput(participationParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, params.editionId, "editions:edit", true);
    if (!scope) return;
    const input = readInput(participationActivationSchema, request.body);
    await db.$transaction(async (tx) => {
      await travar(tx, params.editionId);
      const contexto = await carregar(tx, params.editionId, []);
      const writes = exigir(planActivation({
        participationId: params.participationId,
        active: input.active,
        replacement: input.replacement,
      }, contexto));
      const ids = await aplicarEscritas(tx, params.editionId, writes);
      if (writes.length) {
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId: params.editionId,
            action: input.active ? "participation.reactivated" : "participation.deactivated",
            targetId: params.participationId,
            details: {
              active: input.active,
              replacement: input.replacement ?? null,
              participationIds: ids,
            },
          },
        });
      }
    });
    return { id: params.participationId, active: input.active };
  });
}
