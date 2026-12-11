import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  isoDate, normalizeName, volunteerDuplicateReasons, volunteerPreviewSchema, volunteerProfileSchema, volunteerRegistryQuerySchema,
} from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import type { createAccess } from "./access.js";
import { deny, HttpError, readInput } from "./http.js";
import { permits } from "./permissions.js";
import { listVolunteerRegistry } from "./volunteer-registry.js";

type Access = ReturnType<typeof createAccess>;

export function registerVolunteers(app: FastifyInstance, db: PrismaClient, access: Access) {
  async function requireVolunteers(request: Parameters<Access["requireCoordination"]>[0], reply: Parameters<Access["requireCoordination"]>[1], permission: "volunteers:read" | "volunteers:write") {
    const actor = await access.requireCoordination(request, reply);
    if (!actor) return null;
    if (!permits("COORDINATION", permission)) {
      deny(reply, "forbidden");
      return null;
    }
    return actor;
  }

  app.get("/api/v1/volunteers", async (request, reply) => {
    if (!await requireVolunteers(request, reply, "volunteers:read")) return;
    const query = readInput(volunteerRegistryQuerySchema, request.query);
    return listVolunteerRegistry(db, query);
  });

  app.post("/api/v1/volunteers/preview", async (request, reply) => {
    if (!await requireVolunteers(request, reply, "volunteers:read")) return;
    const input = readInput(volunteerPreviewSchema, request.body);
    const select = { id: true, fullName: true, birthDate: true, phone: true } as const;
    const firstName = input.fullName.split(/\s+/)[0] ?? input.fullName;
    const [byPhone, byName, related] = await Promise.all([
      input.phone ? db.volunteer.findMany({ where: { phone: input.phone }, take: 10, select }) : Promise.resolve([]),
      db.volunteer.findMany({ where: { fullName: { equals: input.fullName, mode: "insensitive" } }, take: 10, select }),
      db.volunteer.findMany({
        where: { fullName: { contains: firstName, mode: "insensitive" } },
        take: 30,
        select,
      }),
    ]);
    const seen = new Set<string>();
    const matches = [...byPhone, ...byName, ...related].flatMap((volunteer) => {
      if (seen.has(volunteer.id)) return [];
      seen.add(volunteer.id);
      const reasons = volunteerDuplicateReasons(
        { fullName: input.fullName, phone: input.phone },
        { fullName: volunteer.fullName, phone: volunteer.phone },
      );
      if (!reasons.length || normalizeName(volunteer.fullName).length === 0) return [];
      return [{ id: volunteer.id, fullName: volunteer.fullName, birthDate: volunteer.birthDate ? isoDate(volunteer.birthDate) : null, reasons }];
    });
    return { matches };
  });

  app.post("/api/v1/volunteers", async (request, reply) => {
    const actor = await requireVolunteers(request, reply, "volunteers:write");
    if (!actor) return;
    const input = readInput(volunteerProfileSchema, request.body);
    const volunteerId = await db.$transaction(async (tx) => {
      const created = await tx.volunteer.create({
        data: {
          fullName: input.fullName,
          birthDate: input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : null,
          phone: input.phone,
          street: input.address?.street ?? null,
          neighborhood: input.address?.neighborhood ?? null,
          streetNumber: input.address?.number ?? null,
          emergencyName: input.emergency?.fullName ?? null,
          emergencyRelationship: input.emergency?.relationship ?? null,
          emergencyPhone: input.emergency?.phone ?? null,
        },
      });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "volunteer.registered", targetId: created.id } });
      return created.id;
    });
    return reply.code(201).send({ volunteerId });
  });

  app.get("/api/v1/volunteers/:volunteerId", async (request, reply) => {
    if (!await requireVolunteers(request, reply, "volunteers:read")) return;
    const { volunteerId } = readInput(z.object({ volunteerId: z.uuid() }), request.params);
    const volunteer = await db.volunteer.findUnique({
      where: { id: volunteerId },
      select: {
        id: true, fullName: true, birthDate: true, phone: true, street: true, neighborhood: true, streetNumber: true,
        emergencyName: true, emergencyRelationship: true, emergencyPhone: true, createdAt: true,
        assignments: {
          orderBy: [{ edition: { year: "desc" } }, { edition: { name: "asc" } }],
          select: {
            role: true, active: true,
            edition: { select: { id: true, name: true, year: true, status: true } },
            team: { select: { name: true } },
            classroom: { select: { name: true } },
          },
        },
      },
    });
    if (!volunteer) throw new HttpError(404, "Voluntário não encontrado.");
    return {
      id: volunteer.id,
      fullName: volunteer.fullName,
      birthDate: volunteer.birthDate ? isoDate(volunteer.birthDate) : null,
      phone: volunteer.phone,
      address: { street: volunteer.street, neighborhood: volunteer.neighborhood, number: volunteer.streetNumber },
      emergency: volunteer.emergencyName && volunteer.emergencyRelationship && volunteer.emergencyPhone
        ? { fullName: volunteer.emergencyName, relationship: volunteer.emergencyRelationship, phone: volunteer.emergencyPhone }
        : null,
      createdAt: volunteer.createdAt ? volunteer.createdAt.toISOString() : null,
      participations: volunteer.assignments.map((item) => ({
        edition: item.edition,
        role: item.role,
        active: item.active,
        teamName: item.team?.name ?? null,
        classroomName: item.classroom?.name ?? null,
      })),
    };
  });
}
