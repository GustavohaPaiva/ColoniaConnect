import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { hasGrant, volunteerNoteSchema, type VolunteerNoteKind } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { Actor, createAccess } from "./access.js";
import { resolverAcessos } from "./acesso-edicao.js";
import { ehCoordenacaoAtiva } from "./concessoes.js";
import { deny, HttpError, readInput } from "./http.js";

type Access = ReturnType<typeof createAccess>;

const editionVolunteerParams = z.object({ editionId: z.uuid(), volunteerId: z.uuid() });

async function coordenacaoGeralNaEdicao(db: PrismaClient, volunteerId: string, editionId: string) {
  if (!await ehCoordenacaoAtiva(db, volunteerId)) return false;
  const acesso = await db.editionAccess.findUnique({
    where: { editionId_volunteerId: { editionId, volunteerId } },
    select: { active: true, kind: true },
  });
  return Boolean(acesso?.active && acesso.kind === "COORDINATION");
}

async function edicoesVisiveisParaNota(
  db: PrismaClient,
  actorVolunteerId: string,
  kind: VolunteerNoteKind,
) {
  const acessos = await db.editionAccess.findMany({
    where: { volunteerId: actorVolunteerId, active: true },
    select: { editionId: true, kind: true },
  });
  const ids: string[] = [];
  const resolvidos = await resolverAcessos(db, actorVolunteerId, acessos.map((acesso) => acesso.editionId));
  const coordenacaoAtiva = kind === "OCCURRENCE" ? await ehCoordenacaoAtiva(db, actorVolunteerId) : false;
  for (const acesso of acessos) {
    const entrada = resolvidos.get(acesso.editionId) ?? null;
    if (!entrada) continue;
    if (entrada.edition.status === "CLOSED" && !hasGrant(entrada.grants, "edition:read-closed")) continue;
    if (kind === "OCCURRENCE") {
      if (acesso.kind !== "COORDINATION" || !coordenacaoAtiva) continue;
    } else if (!hasGrant(entrada.grants, "volunteers:read") && acesso.kind !== "COORDINATION") {
      continue;
    }
    ids.push(acesso.editionId);
  }
  return ids;
}

function publicarNota(row: {
  id: string;
  kind: VolunteerNoteKind;
  title: string;
  body: string;
  createdAt: Date;
  createdBy: { volunteer: { fullName: string } };
  edition: { id: string; name: string; year: number };
}) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.body,
    author: row.createdBy.volunteer.fullName,
    createdAt: row.createdAt.toISOString(),
    edition: row.edition,
  };
}

export function registerVolunteerNotes(app: FastifyInstance, db: PrismaClient, access: Access) {
  async function atorDaSessao(request: FastifyRequest, reply: FastifyReply) {
    const current = await access.actor(request);
    if (!current) {
      deny(reply, "unauthenticated");
      return null;
    }
    if (current.mustChangePassword) {
      deny(reply, "password");
      return null;
    }
    return current;
  }

  async function exigirObservacoes(request: FastifyRequest, reply: FastifyReply, editionId: string, write: boolean) {
    const scope = await access.requireEdition(request, reply, editionId, write ? "volunteers:write" : "volunteers:read", write);
    return scope;
  }

  async function exigirOcorrencias(request: FastifyRequest, reply: FastifyReply, editionId: string, write: boolean) {
    const current = await atorDaSessao(request, reply);
    if (!current) return null;
    if (!await coordenacaoGeralNaEdicao(db, current.volunteerId, editionId)) {
      deny(reply, "forbidden");
      return null;
    }
    const loaded = await access.loadScope(request, editionId);
    if (!loaded.ok) {
      deny(reply, loaded.reason);
      return null;
    }
    if (write && loaded.scope.edition.status === "CLOSED") {
      deny(reply, "closed");
      return null;
    }
    return loaded.scope;
  }

  async function voluntarioOu404(volunteerId: string) {
    const volunteer = await db.volunteer.findUnique({ where: { id: volunteerId }, select: { id: true } });
    if (!volunteer) throw new HttpError(404, "Voluntário não encontrado.");
    return volunteer;
  }

  async function listar(actor: Actor, editionId: string, volunteerId: string, kind: VolunteerNoteKind) {
    await voluntarioOu404(volunteerId);
    const editionIds = await edicoesVisiveisParaNota(db, actor.volunteerId, kind);
    if (!editionIds.includes(editionId)) return { items: [] };
    const rows = await db.volunteerNote.findMany({
      where: { volunteerId, kind, editionId },
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: { select: { volunteer: { select: { fullName: true } } } },
        edition: { select: { id: true, name: true, year: true } },
      },
    });
    return { items: rows.map(publicarNota) };
  }

  async function registrar(
    actor: Actor,
    editionId: string,
    volunteerId: string,
    kind: VolunteerNoteKind,
    input: { title: string; description: string },
  ) {
    await voluntarioOu404(volunteerId);
    const created = await db.$transaction(async (tx) => {
      const note = await tx.volunteerNote.create({
        data: {
          volunteerId,
          editionId,
          kind,
          title: input.title,
          body: input.description,
          createdById: actor.userId,
        },
      });
      await tx.volunteerNoteRevision.create({
        data: {
          noteId: note.id,
          actorId: actor.userId,
          action: "CREATED",
          kind,
          title: input.title,
          body: input.description,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          editionId,
          action: kind === "OCCURRENCE" ? "volunteer.occurrence.created" : "volunteer.observation.created",
          targetId: note.id,
          details: { volunteerId, kind },
        },
      });
      return note;
    });
    return created.id;
  }

  app.get("/api/v1/editions/:editionId/volunteers/:volunteerId/observations", async (request, reply) => {
    const { editionId, volunteerId } = readInput(editionVolunteerParams, request.params);
    const scope = await exigirObservacoes(request, reply, editionId, false);
    if (!scope) return;
    return listar(scope.actor, editionId, volunteerId, "OBSERVATION");
  });

  app.post("/api/v1/editions/:editionId/volunteers/:volunteerId/observations", async (request, reply) => {
    const { editionId, volunteerId } = readInput(editionVolunteerParams, request.params);
    const scope = await exigirObservacoes(request, reply, editionId, true);
    if (!scope) return;
    const input = readInput(volunteerNoteSchema, request.body);
    const id = await registrar(scope.actor, editionId, volunteerId, "OBSERVATION", input);
    return reply.code(201).send({ id });
  });

  app.get("/api/v1/editions/:editionId/volunteers/:volunteerId/occurrences", async (request, reply) => {
    const { editionId, volunteerId } = readInput(editionVolunteerParams, request.params);
    const scope = await exigirOcorrencias(request, reply, editionId, false);
    if (!scope) return;
    return listar(scope.actor, editionId, volunteerId, "OCCURRENCE");
  });

  app.post("/api/v1/editions/:editionId/volunteers/:volunteerId/occurrences", async (request, reply) => {
    const { editionId, volunteerId } = readInput(editionVolunteerParams, request.params);
    const scope = await exigirOcorrencias(request, reply, editionId, true);
    if (!scope) return;
    const input = readInput(volunteerNoteSchema, request.body);
    const id = await registrar(scope.actor, editionId, volunteerId, "OCCURRENCE", input);
    return reply.code(201).send({ id });
  });
}
