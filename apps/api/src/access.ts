import type { FastifyReply, FastifyRequest } from "fastify";
import type { PrismaClient } from "./generated/client.js";
import type { EditionStatus, Role } from "./generated/enums.js";
import { deny, type AccessDenial } from "./http.js";
import { permits, type Permission } from "./permissions.js";
import { digestToken } from "./security.js";

export type Actor = {
  userId: string;
  volunteerId: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
  tokenHash: string;
};

export type Scope = {
  actor: Actor;
  role: Role;
  teamId: string | null;
  classroomId: string | null;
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

export function createAccess(db: PrismaClient, cookieName: string) {
  function tokenHashFrom(request: FastifyRequest) {
    const token = request.cookies[cookieName];
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? digestToken(token) : undefined;
  }

  async function actor(request: FastifyRequest): Promise<Actor | null> {
    const tokenHash = tokenHashFrom(request);
    if (!tokenHash) return null;
    const session = await db.session.findUnique({
      where: { tokenHash },
      include: { user: { include: { volunteer: { select: { fullName: true } } } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active) return null;
    return {
      userId: session.user.id,
      volunteerId: session.user.volunteerId,
      username: session.user.username,
      name: session.user.volunteer.fullName,
      mustChangePassword: session.user.mustChangePassword,
      tokenHash,
    };
  }

  async function loadScope(request: FastifyRequest, editionId: string): Promise<{ ok: true; scope: Scope } | { ok: false; reason: AccessDenial }> {
    const current = await actor(request);
    if (!current) return { ok: false, reason: "unauthenticated" };
    if (current.mustChangePassword) return { ok: false, reason: "password" };
    const assignment = await db.editionAssignment.findFirst({
      where: { editionId, volunteerId: current.volunteerId, active: true },
      include: { edition: true },
    });
    if (!assignment) return { ok: false, reason: "forbidden" };
    if (assignment.role !== "COORDINATION" && assignment.edition.status !== "ACTIVE") return { ok: false, reason: "forbidden" };
    return {
      ok: true,
      scope: {
        actor: current,
        role: assignment.role,
        teamId: assignment.teamId,
        classroomId: assignment.classroomId,
        edition: assignment.edition,
      },
    };
  }

  async function requireEdition(request: FastifyRequest, reply: FastifyReply, editionId: string, permission: Permission, write: boolean) {
    const loaded = await loadScope(request, editionId);
    if (!loaded.ok) {
      deny(reply, loaded.reason);
      return null;
    }
    if (!permits(loaded.scope.role, permission)) {
      deny(reply, "forbidden");
      return null;
    }
    if (write && loaded.scope.edition.status === "CLOSED") {
      deny(reply, "closed");
      return null;
    }
    if (loaded.scope.edition.status === "CLOSED" && !permits(loaded.scope.role, "edition:read-closed")) {
      deny(reply, "forbidden");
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
    const assignment = await db.editionAssignment.findFirst({
      where: { volunteerId: current.volunteerId, role: "COORDINATION", active: true },
      select: { editionId: true },
    });
    if (!assignment) {
      deny(reply, "forbidden");
      return null;
    }
    return current;
  }

  /** Coordenação geral com vínculo ativo em qualquer edição pode gerir o catálogo de edições. */
  async function requireEditionCatalog(request: FastifyRequest, reply: FastifyReply, editionId: string, write: boolean) {
    const current = await requireCoordination(request, reply);
    if (!current) return null;
    const edition = await db.edition.findUnique({ where: { id: editionId } });
    if (!edition) {
      reply.code(404).send({ message: "Edição não encontrada." });
      return null;
    }
    if (write && edition.status === "CLOSED") {
      deny(reply, "closed");
      return null;
    }
    return {
      actor: current,
      role: "COORDINATION" as const,
      teamId: null,
      classroomId: null,
      edition,
    } satisfies Scope;
  }

  return { actor, loadScope, requireEdition, requireCoordination, requireEditionCatalog, tokenHashFrom };
}
