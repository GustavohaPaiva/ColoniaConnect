import type { FastifyReply, FastifyRequest } from "fastify";
import type { PermissionGrant, PermissionId } from "@colonia/shared";
import { coordinationGrants } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { EditionStatus, Role } from "./generated/enums.js";
import { resolverAcesso } from "./acesso-edicao.js";
import { ehCoordenacaoAtiva, hasGrantOnAnyEdition, temVinculoDeCoordenacao } from "./concessoes.js";
import { bancoReal } from "./banco-real.js";
import { deny, type AccessDenial } from "./http.js";
import { contextoPedido } from "./pedido.js";
import { digestToken } from "./security.js";

export type Actor = {
  userId: string;
  volunteerId: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
  generalCoordination: boolean;
  tokenHash: string;
};

export type Scope = {
  actor: Actor;
  role: Role;
  teamId: string | null;
  classroomId: string | null;
  classroomIds: string[];
  teamIds: string[];
  grants: PermissionGrant[];
  edition: {
    id: string;
    status: EditionStatus;
    name: string;
    year: number;
    startDate: Date;
    endDate: Date;
    ageReferenceDate: Date;
  };
};

const editionEditors: PermissionId[] = ["editions:read", "editions:create", "editions:edit", "editions:delete"];

type SessaoSql = {
  expires_at: Date;
  user_id: string;
  volunteer_id: string;
  username: string;
  active: boolean;
  must_change_password: boolean;
  general_coordination: boolean;
  full_name: string;
};

export function createAccess(db: PrismaClient, cookieName: string) {
  function tokenHashFrom(request: FastifyRequest) {
    const token = request.cookies[cookieName];
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? digestToken(token) : undefined;
  }

  async function lerSessao(tokenHash: string) {
    if (bancoReal(db)) {
      const rows = await db.$queryRaw<SessaoSql[]>`
        SELECT s.expires_at,
          u.id AS user_id,
          u.volunteer_id,
          u.username,
          u.active,
          u.must_change_password,
          u.general_coordination,
          v.full_name
        FROM colonia.sessions s
        INNER JOIN colonia.users u ON u.id = s.user_id
        INNER JOIN colonia.volunteers v ON v.id = u.volunteer_id
        WHERE s.token_hash = ${tokenHash}
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) return null;
      return {
        expiresAt: row.expires_at,
        user: {
          id: row.user_id,
          volunteerId: row.volunteer_id,
          username: row.username,
          active: row.active,
          mustChangePassword: row.must_change_password,
          generalCoordination: row.general_coordination,
          volunteer: { fullName: row.full_name },
        },
      };
    }
    return db.session.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        user: {
          select: {
            id: true,
            volunteerId: true,
            username: true,
            active: true,
            mustChangePassword: true,
            generalCoordination: true,
            volunteer: { select: { fullName: true } },
          },
        },
      },
    });
  }

  async function actor(request: FastifyRequest): Promise<Actor | null> {
    const pedido = contextoPedido();
    if (pedido?.actorCarregado) return pedido.actor;
    const tokenHash = tokenHashFrom(request);
    if (!tokenHash) {
      if (pedido) {
        pedido.actorCarregado = true;
        pedido.actor = null;
      }
      return null;
    }
    const session = await lerSessao(tokenHash);
    const atual = !session || session.expiresAt <= new Date() || !session.user.active ? null : {
      userId: session.user.id,
      volunteerId: session.user.volunteerId,
      username: session.user.username,
      name: session.user.volunteer.fullName,
      mustChangePassword: session.user.mustChangePassword,
      generalCoordination: Boolean(session.user.generalCoordination),
      tokenHash,
    };
    if (pedido) {
      pedido.actorCarregado = true;
      pedido.actor = atual;
    }
    return atual;
  }

  function escopoDe(current: Actor, entrada: NonNullable<Awaited<ReturnType<typeof resolverAcesso>>>): Scope {
    return {
      actor: current,
      role: entrada.role,
      teamId: entrada.teamId,
      classroomId: entrada.classroomId,
      classroomIds: entrada.classroomIds,
      teamIds: entrada.teamIds,
      grants: entrada.grants,
      edition: entrada.edition,
    };
  }

  async function loadScope(request: FastifyRequest, editionId: string): Promise<{ ok: true; scope: Scope } | { ok: false; reason: AccessDenial }> {
    const current = await actor(request);
    if (!current) return { ok: false, reason: "unauthenticated" };
    if (current.mustChangePassword) return { ok: false, reason: "password" };
    const entrada = await resolverAcesso(db, current.volunteerId, editionId);
    if (!entrada) return { ok: false, reason: "forbidden" };
    if (entrada.edition.status === "DRAFT" && entrada.role !== "COORDINATION" && !entrada.grants.some((grant) => editionEditors.includes(grant.permission))) {
      return { ok: false, reason: "forbidden" };
    }
    if (entrada.edition.status === "CLOSED" && !entrada.grants.some((grant) => grant.permission === "edition:read-closed")) {
      return { ok: false, reason: "forbidden" };
    }
    return { ok: true, scope: escopoDe(current, entrada) };
  }

  async function requireEdition(request: FastifyRequest, reply: FastifyReply, editionId: string, permission: PermissionId, write: boolean) {
    const loaded = await loadScope(request, editionId);
    if (!loaded.ok) {
      deny(reply, loaded.reason);
      return null;
    }
    if (!loaded.scope.grants.some((grant) => grant.permission === permission)) {
      deny(reply, "forbidden");
      return null;
    }
    if (write && loaded.scope.edition.status === "CLOSED") {
      deny(reply, "closed");
      return null;
    }
    return loaded.scope;
  }

  async function requireCoordination(request: FastifyRequest, reply: FastifyReply) {
    const current = await actor(request);
    if (!current) {
      deny(reply, "unauthenticated");
      return null;
    }
    if (current.mustChangePassword) {
      deny(reply, "password");
      return null;
    }
    if (!await ehCoordenacaoAtiva(db, current.volunteerId)) {
      deny(reply, "forbidden");
      return null;
    }
    return current;
  }

  /** Coordenação geral em qualquer edição, ou alguém com uma das permissões em alguma edição. */
  async function requireAnywhere(request: FastifyRequest, reply: FastifyReply, permission: PermissionId | readonly PermissionId[]) {
    const current = await actor(request);
    if (!current) {
      deny(reply, "unauthenticated");
      return null;
    }
    if (current.mustChangePassword) {
      deny(reply, "password");
      return null;
    }
    const permissoes = typeof permission === "string" ? [permission] : permission;
    if (await ehCoordenacaoAtiva(db, current.volunteerId)) return current;
    for (const item of permissoes) {
      if (await hasGrantOnAnyEdition(db, current.volunteerId, item)) return current;
    }
    deny(reply, "forbidden");
    return null;
  }

  /**
   * Administração do catálogo. O cargo permanente não abre uma edição:
   * o acesso vem do vínculo ativo nesta edição, ou de coordenação ativa em outra.
   * Edição com acesso revogado continua fechada, inclusive para quem tem o cargo.
   */
  async function requireEditionCatalog(request: FastifyRequest, reply: FastifyReply, editionId: string, permission: PermissionId | readonly PermissionId[], write: boolean) {
    const current = await actor(request);
    if (!current) {
      deny(reply, "unauthenticated");
      return null;
    }
    if (current.mustChangePassword) {
      deny(reply, "password");
      return null;
    }
    const edition = await db.edition.findUnique({
      where: { id: editionId },
      select: { id: true, status: true, name: true, year: true, startDate: true, endDate: true, ageReferenceDate: true },
    });
    if (!edition) {
      reply.code(404).send({ message: "Edição não encontrada." });
      return null;
    }
    if (write && edition.status === "CLOSED") {
      deny(reply, "closed");
      return null;
    }
    const acessoDestaEdicao = db.editionAccess?.findUnique ? await db.editionAccess.findUnique({
      where: { editionId_volunteerId: { editionId, volunteerId: current.volunteerId } },
      select: { active: true },
    }) : null;
    if (acessoDestaEdicao && !acessoDestaEdicao.active) {
      deny(reply, "forbidden");
      return null;
    }
    const permissoes = typeof permission === "string" ? [permission] : permission;
    const entrada = await resolverAcesso(db, current.volunteerId, editionId);
    if (entrada && (entrada.role === "COORDINATION" || entrada.grants.some((grant) => permissoes.includes(grant.permission)))) {
      return escopoDe(current, entrada);
    }
    if (await temVinculoDeCoordenacao(db, current.volunteerId)) {
      return {
        actor: current,
        role: "COORDINATION" as const,
        teamId: null,
        classroomId: null,
        classroomIds: [],
        teamIds: [],
        grants: coordinationGrants(),
        edition,
      } satisfies Scope;
    }
    deny(reply, "forbidden");
    return null;
  }

  return { actor, loadScope, requireEdition, requireCoordination, requireAnywhere, requireEditionCatalog, tokenHashFrom };
}
