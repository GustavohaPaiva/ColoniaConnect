import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  coordinationGrants, grantCovers, grantError, mergeGrants, parseGrants, permissionCatalog, permissionGrantSchema, rascunhoCopiaPermissoes, usernameSchema,
  type AccessLink, type PermissionGrant,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess, Scope } from "./access.js";
import { ehCoordenacaoAtiva, grantsExplicitas, salvarConcessoes } from "./concessoes.js";
import { HttpError, readInput } from "./http.js";
import { hashPassword, temporaryPassword } from "./security.js";

type Access = ReturnType<typeof createAccess>;

const editionParams = z.object({ editionId: z.uuid() });
const personParams = z.object({ editionId: z.uuid(), volunteerId: z.uuid() });
const criarAcessoSchema = z.object({
  volunteerId: z.uuid(),
  username: usernameSchema.optional(),
  active: z.boolean(),
  grants: z.array(permissionGrantSchema).max(permissionCatalog.length).default([]),
}).strict();
const ativacaoSchema = z.object({ active: z.boolean() }).strict();
const permissoesSchema = z.object({
  grants: z.array(permissionGrantSchema).max(permissionCatalog.length),
}).strict();
const copiaSchema = z.object({
  sourceVolunteerId: z.uuid(),
  targetVolunteerId: z.uuid(),
}).strict();

function vinculoDoEscopo(scope: Scope): AccessLink {
  return {
    classroomId: scope.classroomId,
    teamId: scope.teamId,
    classroomIds: scope.classroomIds,
    teamIds: scope.teamIds,
  };
}

function concessoesInformadas(input: unknown) {
  const parsed = parseGrants(input);
  if (!parsed.ok) throw new HttpError(400, parsed.message);
  return parsed.grants;
}

function validarConcessoes(
  current: readonly PermissionGrant[],
  proposed: readonly PermissionGrant[],
  ceiling: readonly PermissionGrant[],
  actorLink: AccessLink,
  targetLink: AccessLink,
  classroomIds: readonly string[],
  teamIds: readonly string[],
) {
  for (const grant of proposed) {
    const message = grantError(grant, targetLink, classroomIds, teamIds);
    if (message) throw new HttpError(400, message);
  }
  const acima = new Set(current.filter((grant) => {
    const allowed = ceiling.find((item) => item.permission === grant.permission);
    return !allowed || !grantCovers(allowed, grant, actorLink, targetLink);
  }).map((grant) => grant.permission));
  if (proposed.some((grant) => acima.has(grant.permission))) {
    throw new HttpError(409, "Não é possível alterar uma permissão maior que a sua.");
  }
  const merged = mergeGrants(current, proposed, ceiling, actorLink, targetLink);
  if (!merged.ok) throw new HttpError(409, merged.message);
  const ids = merged.grants.map((grant) => grant.permission);
  if (new Set(ids).size !== ids.length) throw new HttpError(409, "Não é possível alterar uma permissão maior que a sua.");
  return merged.grants;
}

function conflitoUnico(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "P2002") return null;
  const alvo = "meta" in error ? JSON.stringify(error.meta ?? "").toLowerCase() : "";
  if (alvo.includes("username")) return "Este usuário já está em uso.";
  return "Esta pessoa já tem acesso nesta edição.";
}

async function vinculoDaPessoa(db: PrismaClient, editionId: string, volunteerId: string): Promise<AccessLink> {
  const rows = await db.participation.findMany({
    where: { editionId, volunteerId, active: true },
    select: { classroomId: true, teamId: true },
  });
  const classroomIds = [...new Set(rows.flatMap((row) => row.classroomId ? [row.classroomId] : []))];
  const teamIds = [...new Set(rows.flatMap((row) => row.teamId ? [row.teamId] : []))];
  return { classroomId: classroomIds[0] ?? null, teamId: teamIds[0] ?? null, classroomIds, teamIds };
}

async function destinosDaEdicao(db: PrismaClient, editionId: string) {
  const [classrooms, teams] = await Promise.all([
    db.classroom.findMany({ where: { editionId }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } }),
    db.team.findMany({ where: { editionId }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } }),
  ]);
  return { classrooms, teams };
}

async function protegerMutacao(db: PrismaClient, scope: Scope, editionId: string, volunteerId: string) {
  if (scope.actor.volunteerId === volunteerId) throw new HttpError(403, "Você não pode alterar as próprias permissões.");
  const acesso = await db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId } } });
  if (acesso?.kind === "COORDINATION") throw new HttpError(403, "A matriz da coordenação geral é somente leitura.");
  if (await ehCoordenacaoAtiva(db, volunteerId) && scope.role !== "COORDINATION") {
    throw new HttpError(403, "A coordenação geral não é alterada por este acesso.");
  }
  return acesso;
}

const pessoaSelect = {
  id: true,
  fullName: true,
  phone: true,
  user: { select: { id: true, username: true, active: true, mustChangePassword: true } },
} as const;

function resumirPessoa(
  volunteer: {
    id: string;
    fullName: string;
    phone: string | null;
    user: { id: string; username: string; active: boolean; mustChangePassword: boolean } | null;
    editionAccess: Array<{ active: boolean; kind: "OPERATIONAL" | "COORDINATION" }>;
    participations: Array<{
      id: string;
      active: boolean;
      participationFunction: "COORDINATOR" | "SUPPORT" | "MONITOR" | "VOLUNTEER";
      classroomId: string | null;
      teamId: string | null;
      classroom: { name: string } | null;
      team: { name: string } | null;
    }>;
  },
) {
  const acesso = volunteer.editionAccess[0] ?? null;
  return {
    volunteerId: volunteer.id,
    fullName: volunteer.fullName,
    phone: volunteer.phone,
    username: volunteer.user?.username ?? null,
    hasAccount: Boolean(volunteer.user),
    userActive: volunteer.user?.active ?? false,
    mustChangePassword: volunteer.user?.mustChangePassword ?? false,
    access: acesso ? { active: acesso.active, kind: acesso.kind } : null,
    participations: volunteer.participations.map((item) => ({
      id: item.id,
      active: item.active,
      participationFunction: item.participationFunction,
      classroomId: item.classroomId,
      classroomName: item.classroom?.name ?? null,
      teamId: item.teamId,
      teamName: item.team?.name ?? null,
    })),
  };
}

function ator(scope: Scope) {
  return {
    coordination: scope.role === "COORDINATION",
    grants: scope.grants,
    classroomIds: scope.classroomIds,
    teamIds: scope.teamIds,
    canResetPassword: scope.grants.some((grant) => grant.permission === "accounts:reset"),
  };
}

export function registerAccessAdmin(app: FastifyInstance, db: PrismaClient, access: Access) {
  app.get("/api/v1/editions/:editionId/access", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", false);
    if (!scope) return;
    const [volunteers, destinos] = await Promise.all([
      db.volunteer.findMany({
        orderBy: { fullName: "asc" },
        select: {
          ...pessoaSelect,
          editionAccess: { where: { editionId }, select: { active: true, kind: true } },
          participations: {
            where: { editionId },
            select: {
              id: true, active: true, participationFunction: true, classroomId: true, teamId: true,
              classroom: { select: { name: true } }, team: { select: { name: true } },
            },
            orderBy: [{ active: "desc" }, { id: "asc" }],
          },
        },
      }),
      destinosDaEdicao(db, editionId),
    ]);
    const people = volunteers.map(resumirPessoa);
    return {
      summary: {
        activeAccess: people.filter((person) => person.access?.active).length,
        disabledAccess: people.filter((person) => person.access && !person.access.active).length,
        withoutAccount: people.filter((person) => !person.hasAccount).length,
        withoutEditionAccess: people.filter((person) => person.hasAccount && !person.access).length,
      },
      classrooms: destinos.classrooms,
      teams: destinos.teams,
      actor: ator(scope),
      people,
    };
  });

  app.get("/api/v1/editions/:editionId/access/:volunteerId", async (request, reply) => {
    const { editionId, volunteerId } = readInput(personParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", false);
    if (!scope) return;
    const volunteer = await db.volunteer.findUnique({
      where: { id: volunteerId },
      select: {
        ...pessoaSelect,
        editionAccess: { where: { editionId }, select: { active: true, kind: true } },
        participations: {
          where: { editionId },
          select: {
            id: true, active: true, participationFunction: true, classroomId: true, teamId: true,
            classroom: { select: { name: true } }, team: { select: { name: true } },
          },
          orderBy: [{ active: "desc" }, { id: "asc" }],
        },
      },
    });
    if (!volunteer) throw new HttpError(404, "Pessoa não encontrada.");
    const person = resumirPessoa(volunteer);
    const grants = person.access?.kind === "COORDINATION"
      ? coordinationGrants()
      : person.access
        ? await grantsExplicitas(db, editionId, volunteerId)
        : [];
    const coordenacao = await ehCoordenacaoAtiva(db, volunteerId);
    const destinos = await destinosDaEdicao(db, editionId);
    return {
      ...person,
      grants,
      classrooms: destinos.classrooms,
      teams: destinos.teams,
      actor: {
        ...ator(scope),
        canResetPassword: Boolean(volunteer.user) && scope.grants.some((grant) => grant.permission === "accounts:reset") && (!coordenacao || scope.role === "COORDINATION"),
      },
    };
  });

  app.post("/api/v1/editions/:editionId/access/copy-preview", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", false);
    if (!scope) return;
    const input = readInput(copiaSchema, request.body);
    if (input.sourceVolunteerId === input.targetVolunteerId) {
      throw new HttpError(400, "Escolha outra pessoa como modelo.");
    }
    const [origem, alvoPessoa, destinos, alvo] = await Promise.all([
      db.volunteer.findUnique({
        where: { id: input.sourceVolunteerId },
        select: { id: true, editionAccess: { where: { editionId }, select: { kind: true, active: true } } },
      }),
      db.volunteer.findUnique({ where: { id: input.targetVolunteerId }, select: { id: true } }),
      destinosDaEdicao(db, editionId),
      vinculoDaPessoa(db, editionId, input.targetVolunteerId),
    ]);
    if (!origem || !alvoPessoa) throw new HttpError(404, "Pessoa não encontrada.");
    const acessoOrigem = origem.editionAccess[0] ?? null;
    const origemAtiva = Boolean(acessoOrigem?.active);
    const sourceGrants = !origemAtiva
      ? []
      : acessoOrigem?.kind === "COORDINATION"
        ? coordinationGrants()
        : await grantsExplicitas(db, editionId, origem.id);
    return rascunhoCopiaPermissoes({
      sourceKind: origemAtiva ? acessoOrigem?.kind ?? null : null,
      sourceGrants,
      actorGrants: scope.grants,
      actorLink: vinculoDoEscopo(scope),
      targetLink: alvo,
      classroomIds: destinos.classrooms.map((item) => item.id),
      teamIds: destinos.teams.map((item) => item.id),
    });
  });

  app.post("/api/v1/editions/:editionId/access", async (request, reply) => {
    const { editionId } = readInput(editionParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", true);
    if (!scope) return;
    const input = readInput(criarAcessoSchema, request.body);
    if (scope.actor.volunteerId === input.volunteerId) throw new HttpError(403, "Você não pode alterar as próprias permissões.");
    if (await ehCoordenacaoAtiva(db, input.volunteerId)) throw new HttpError(403, "A coordenação geral já possui acesso administrativo.");
    const volunteer = await db.volunteer.findUnique({ where: { id: input.volunteerId }, select: pessoaSelect });
    if (!volunteer) throw new HttpError(404, "Pessoa não encontrada.");
    if (volunteer.user && !volunteer.user.active) throw new HttpError(409, "A conta não está ativa.");
    if (volunteer.user && input.username && input.username !== volunteer.user.username) {
      throw new HttpError(400, "Esta pessoa já tem conta. O usuário atual permanece.");
    }
    if (!volunteer.user && !input.username) throw new HttpError(400, "Informe o usuário.");
    const existente = await db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId: volunteer.id } } });
    if (existente?.active) throw new HttpError(409, "Esta pessoa já tem acesso nesta edição.");
    if (existente) throw new HttpError(409, "O acesso desta pessoa já existe e está desabilitado. Use Gerenciar para habilitá-lo.");
    const [destinos, alvo] = await Promise.all([
      destinosDaEdicao(db, editionId),
      vinculoDaPessoa(db, editionId, volunteer.id),
    ]);
    const grants = validarConcessoes(
      [],
      concessoesInformadas(input.grants),
      scope.grants,
      vinculoDoEscopo(scope),
      alvo,
      destinos.classrooms.map((item) => item.id),
      destinos.teams.map((item) => item.id),
    );
    const senha = volunteer.user ? null : temporaryPassword();
    const passwordHash = senha ? await hashPassword(senha) : null;
    const username = volunteer.user?.username ?? input.username!;
    try {
      await db.$transaction(async (tx) => {
        const edicao = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status::text AS status FROM colonia.editions WHERE id = ${editionId}::uuid FOR UPDATE`;
        if (edicao[0]?.status === "CLOSED") throw new HttpError(409, "Esta edição está encerrada e não pode ser alterada.");
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM colonia.volunteers WHERE id = ${volunteer.id}::uuid FOR UPDATE`;
        if (locked.length === 0) throw new HttpError(404, "Pessoa não encontrada.");
        const repetido = await tx.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId: volunteer.id } } });
        if (repetido) throw new HttpError(409, "Esta pessoa já tem acesso nesta edição.");
        if (!volunteer.user) {
          await tx.user.create({
            data: { username, volunteerId: volunteer.id, passwordHash: passwordHash!, mustChangePassword: true },
          });
        }
        await tx.editionAccess.create({
          data: {
            editionId,
            volunteerId: volunteer.id,
            kind: "OPERATIONAL",
            active: input.active,
            revokedAt: input.active ? null : new Date(),
          },
        });
        await salvarConcessoes(tx as PrismaClient, editionId, volunteer.id, grants, scope.actor.userId);
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId,
            action: "access.created",
            targetId: volunteer.id,
            details: { createdAccount: !volunteer.user, active: input.active, username, permissions: grants.map((grant) => grant.permission) },
          },
        });
      });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      const mensagem = conflitoUnico(error);
      if (mensagem) throw new HttpError(409, mensagem);
      throw error;
    }
    return reply.code(201).send({
      volunteerId: volunteer.id,
      username,
      createdAccount: !volunteer.user,
      active: input.active,
      ...(senha ? { temporaryPassword: senha } : {}),
    });
  });

  app.post("/api/v1/editions/:editionId/access/:volunteerId/activation", async (request, reply) => {
    const { editionId, volunteerId } = readInput(personParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", true);
    if (!scope) return;
    const input = readInput(ativacaoSchema, request.body);
    const acesso = await protegerMutacao(db, scope, editionId, volunteerId);
    if (!acesso) throw new HttpError(404, "Esta pessoa ainda não tem acesso nesta edição.");
    if (acesso.active !== input.active) {
      await db.$transaction(async (tx) => {
        if (input.active) {
          const edicao = await tx.$queryRaw<Array<{ status: string }>>`
            SELECT status::text AS status FROM colonia.editions WHERE id = ${editionId}::uuid FOR UPDATE`;
          if (edicao[0]?.status === "CLOSED") throw new HttpError(409, "Esta edição está encerrada e não pode ser alterada.");
        }
        await tx.editionAccess.update({
          where: { editionId_volunteerId: { editionId, volunteerId } },
          data: { active: input.active, revokedAt: input.active ? null : new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId: scope.actor.userId,
            editionId,
            action: input.active ? "access.enabled" : "access.disabled",
            targetId: volunteerId,
            details: { active: input.active },
          },
        });
      });
    }
    return { volunteerId, active: input.active };
  });

  app.put("/api/v1/editions/:editionId/access/:volunteerId/permissions", async (request, reply) => {
    const { editionId, volunteerId } = readInput(personParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "access:manage", true);
    if (!scope) return;
    const input = readInput(permissoesSchema, request.body);
    const acesso = await protegerMutacao(db, scope, editionId, volunteerId);
    if (!acesso) throw new HttpError(404, "Esta pessoa ainda não tem acesso nesta edição.");
    const grants = await db.$transaction(async (tx) => {
      const bloqueio = await tx.$queryRaw<Array<{ volunteer_id: string }>>`
        SELECT volunteer_id FROM colonia.edition_access
        WHERE edition_id = ${editionId}::uuid AND volunteer_id = ${volunteerId}::uuid
        FOR UPDATE`;
      if (bloqueio.length === 0) throw new HttpError(404, "Esta pessoa ainda não tem acesso nesta edição.");
      const cliente = tx as unknown as PrismaClient;
      const [destinos, alvo, current] = await Promise.all([
        destinosDaEdicao(cliente, editionId),
        vinculoDaPessoa(cliente, editionId, volunteerId),
        grantsExplicitas(cliente, editionId, volunteerId),
      ]);
      const proximas = validarConcessoes(
        current,
        concessoesInformadas(input.grants),
        scope.grants,
        vinculoDoEscopo(scope),
        alvo,
        destinos.classrooms.map((item) => item.id),
        destinos.teams.map((item) => item.id),
      );
      await salvarConcessoes(tx, editionId, volunteerId, proximas, scope.actor.userId);
      await tx.auditLog.create({
        data: {
          actorId: scope.actor.userId,
          editionId,
          action: "access.permissions.updated",
          targetId: volunteerId,
          details: {
            permissions: proximas.map((grant) => ({
              permission: grant.permission,
              scope: grant.scope,
              classroomIds: grant.classroomIds,
              teamIds: grant.teamIds,
            })),
          },
        },
      });
      return proximas;
    });
    return { grants };
  });

  app.post("/api/v1/editions/:editionId/access/:volunteerId/password", async (request, reply) => {
    const { editionId, volunteerId } = readInput(personParams, request.params);
    const scope = await access.requireEditionCatalog(request, reply, editionId, "accounts:reset", true);
    if (!scope) return;
    const acesso = await db.editionAccess.findUnique({ where: { editionId_volunteerId: { editionId, volunteerId } } });
    if (!acesso) throw new HttpError(404, "Esta pessoa ainda não tem acesso nesta edição.");
    if ((acesso.kind === "COORDINATION" || await ehCoordenacaoAtiva(db, volunteerId)) && scope.role !== "COORDINATION") {
      throw new HttpError(403, "A coordenação geral não é alterada por este acesso.");
    }
    const user = await db.user.findUnique({ where: { volunteerId }, select: { id: true, username: true, active: true, volunteer: { select: { fullName: true } } } });
    if (!user?.active) throw new HttpError(409, "A conta não está ativa.");
    const senha = temporaryPassword();
    const passwordHash = await hashPassword(senha);
    const updated = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM colonia.users WHERE id = ${user.id}::uuid AND active FOR UPDATE`;
      if (rows.length === 0) return false;
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: true } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({
        data: {
          actorId: scope.actor.userId,
          editionId,
          action: "access.password.reset",
          targetId: volunteerId,
          details: { global: true, username: user.username },
        },
      });
      return true;
    });
    if (!updated) throw new HttpError(409, "A conta não está ativa.");
    return { username: user.username, name: user.volunteer.fullName, temporaryPassword: senha, global: true };
  });
}
