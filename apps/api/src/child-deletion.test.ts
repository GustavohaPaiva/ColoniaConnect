import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "./generated/client.js";
import { acessoDeTeste } from "./acesso-teste.js";
import { createApp } from "./app.js";
import { deleteChild } from "./enrollment-flow.js";

const actorId = randomUUID();

type Enrollment = { id: string; childId: string; editionId: string };
type Occurrence = { id: string; enrollmentId: string; description: string };
type Revision = { occurrenceId: string };
type Attendance = { enrollmentId: string; status: string };
type Link = { childId: string; guardianId: string };

function memory(input: {
  children: string[];
  enrollments: Enrollment[];
  occurrences: Occurrence[];
  revisions: Revision[];
  attendance: Attendance[];
  changes: Attendance[];
  links: Link[];
  guardians: string[];
  medications: string[];
  restrictions: string[];
}) {
  const state = {
    children: new Set(input.children),
    enrollments: [...input.enrollments],
    occurrences: [...input.occurrences],
    revisions: [...input.revisions],
    attendance: [...input.attendance],
    changes: [...input.changes],
    links: [...input.links],
    guardians: new Set(input.guardians),
    medications: new Set(input.medications),
    restrictions: new Set(input.restrictions),
    audits: [] as Array<Record<string, string | null>>,
  };
  const tx = {
    enrollment: {
      findMany: async ({ where }: { where: { childId: string } }) => state.enrollments.filter((item) => item.childId === where.childId).map((item) => ({ id: item.id })),
      deleteMany: async ({ where }: { where: { id: { in: string[] }; childId: string } }) => {
        state.enrollments = state.enrollments.filter((item) => !(where.id.in.includes(item.id) && item.childId === where.childId));
        return { count: 0 };
      },
    },
    occurrence: {
      findMany: async ({ where }: { where: { enrollmentId: { in: string[] } } }) => state.occurrences.filter((item) => where.enrollmentId.in.includes(item.enrollmentId)).map((item) => ({ id: item.id })),
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        state.occurrences = state.occurrences.filter((item) => !where.id.in.includes(item.id));
        return { count: 0 };
      },
    },
    occurrenceRevision: {
      deleteMany: async ({ where }: { where: { occurrenceId: { in: string[] } } }) => {
        state.revisions = state.revisions.filter((item) => !where.occurrenceId.in.includes(item.occurrenceId));
        return { count: 0 };
      },
    },
    attendanceChange: {
      deleteMany: async ({ where }: { where: { enrollmentId: { in: string[] } } }) => {
        state.changes = state.changes.filter((item) => !where.enrollmentId.in.includes(item.enrollmentId));
        return { count: 0 };
      },
    },
    attendance: {
      deleteMany: async ({ where }: { where: { enrollmentId: { in: string[] } } }) => {
        state.attendance = state.attendance.filter((item) => !where.enrollmentId.in.includes(item.enrollmentId));
        return { count: 0 };
      },
    },
    childGuardian: {
      findMany: async ({ where }: { where: { childId: string } }) => state.links.filter((item) => item.childId === where.childId),
      deleteMany: async ({ where }: { where: { childId: string } }) => {
        state.links = state.links.filter((item) => item.childId !== where.childId);
        return { count: 0 };
      },
      count: async ({ where }: { where: { guardianId: string } }) => state.links.filter((item) => item.guardianId === where.guardianId).length,
    },
    guardian: {
      delete: async ({ where }: { where: { id: string } }) => { state.guardians.delete(where.id); },
    },
    medication: {
      deleteMany: async ({ where }: { where: { childId: string } }) => { state.medications.delete(where.childId); return { count: 0 }; },
    },
    childRestriction: {
      deleteMany: async ({ where }: { where: { childId: string } }) => { state.restrictions.delete(where.childId); return { count: 0 }; },
    },
    auditLog: { create: async ({ data }: { data: Record<string, string | null> }) => { state.audits.push(data); } },
    child: { delete: async ({ where }: { where: { id: string } }) => { state.children.delete(where.id); } },
  };
  const db = {
    child: { findUnique: async ({ where }: { where: { id: string } }) => state.children.has(where.id) ? { id: where.id } : null },
    $transaction: async (run: (client: typeof tx) => Promise<void>) => run(tx),
  } as unknown as PrismaClient;
  return { db, state };
}

test("exclui a criança, as matrículas e o histórico, e preserva o responsável compartilhado", async () => {
  const editionId = randomUUID();
  const otherEditionId = randomUUID();
  const childId = randomUUID();
  const siblingId = randomUUID();
  const sharedGuardian = randomUUID();
  const exclusiveGuardian = randomUUID();
  const currentEnrollment = randomUUID();
  const previousEnrollment = randomUUID();
  const siblingEnrollment = randomUUID();
  const occurrenceId = randomUUID();
  const { db, state } = memory({
    children: [childId, siblingId],
    enrollments: [
      { id: currentEnrollment, childId, editionId },
      { id: previousEnrollment, childId, editionId: otherEditionId },
      { id: siblingEnrollment, childId: siblingId, editionId },
    ],
    occurrences: [{ id: occurrenceId, enrollmentId: currentEnrollment, description: "queda" }],
    revisions: [{ occurrenceId }],
    attendance: [{ enrollmentId: currentEnrollment, status: "PRESENT" }],
    changes: [{ enrollmentId: currentEnrollment, status: "PRESENT" }],
    links: [
      { childId, guardianId: sharedGuardian },
      { childId, guardianId: exclusiveGuardian },
      { childId: siblingId, guardianId: sharedGuardian },
    ],
    guardians: [sharedGuardian, exclusiveGuardian],
    medications: [childId],
    restrictions: [childId],
  });

  await deleteChild(db, { editionId, childId, actorId });

  expect(state.children.has(childId)).toBe(false);
  expect(state.children.has(siblingId)).toBe(true);
  expect(state.enrollments.map((item) => item.id)).toEqual([siblingEnrollment]);
  expect(state.occurrences).toEqual([]);
  expect(state.revisions).toEqual([]);
  expect(state.attendance).toEqual([]);
  expect(state.changes).toEqual([]);
  expect(state.links).toEqual([{ childId: siblingId, guardianId: sharedGuardian }]);
  expect(state.guardians.has(sharedGuardian)).toBe(true);
  expect(state.guardians.has(exclusiveGuardian)).toBe(false);
  expect(state.medications.has(childId)).toBe(false);
  expect(state.restrictions.has(childId)).toBe(false);
  expect(state.audits).toEqual([{ actorId, editionId, action: "child.deleted", targetId: childId }]);
});

test("criança ausente não apaga outros cadastros", async () => {
  const childId = randomUUID();
  const { db, state } = memory({
    children: [], enrollments: [], occurrences: [], revisions: [], attendance: [], changes: [], links: [], guardians: [], medications: [], restrictions: [],
  });
  await expect(deleteChild(db, { editionId: randomUUID(), childId, actorId })).rejects.toMatchObject({ statusCode: 404, message: "Criança não encontrada." });
  expect(state.audits).toEqual([]);
});

const origin = "http://localhost:5173";
const cookie = `colonia_session=${"a".repeat(43)}`;

function httpFixture(role = "COORDINATION", editionStatus = "ACTIVE", mustChangePassword = false) {
  const editionId = randomUUID();
  const findUnique = vi.fn();
  const edition = {
    id: editionId, status: editionStatus, name: "Edição", year: 2027,
    startDate: new Date("2027-01-16T00:00:00.000Z"), endDate: new Date("2027-01-31T00:00:00.000Z"), ageReferenceDate: new Date("2027-01-16T00:00:00.000Z"),
  };
  const acesso = acessoDeTeste(role, editionId, edition);
  const db = {
    session: { findUnique: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60000),
      user: { id: "user", username: "coord", active: true, mustChangePassword, volunteerId: "volunteer", volunteer: { fullName: "Coordenação" } } }) },
    ...acesso,
    editionAssignment: { findFirst: vi.fn().mockImplementation(async ({ where }) =>
      where.editionId === editionId ? { role, teamId: null, classroomId: role === "CLASS_COORDINATOR" ? "room" : null, edition } : null) },
    child: { findUnique },
  };
  return { editionId, findUnique, client: db as unknown as PrismaClient };
}

test("a exclusão exige children:delete e não consulta a criança sem autorização", async () => {
  const childId = randomUUID();
  for (const scenario of [
    { role: "COORDINATION", temporary: false, foreign: false, cookie: "", status: 401 },
    { role: "COORDINATION", temporary: true, foreign: false, cookie, status: 403 },
    { role: "CLASS_COORDINATOR", temporary: false, foreign: false, cookie, status: 403 },
    { role: "KITCHEN", temporary: false, foreign: false, cookie, status: 403 },
    { role: "RECREATION", temporary: false, foreign: false, cookie, status: 403 },
    { role: "FINANCE", temporary: false, foreign: false, cookie, status: 403 },
    { role: "PURCHASING", temporary: false, foreign: false, cookie, status: 403 },
    { role: "REGISTRATION", temporary: false, foreign: false, cookie, status: 403 },
    { role: "MONITOR", temporary: false, foreign: false, cookie, status: 403 },
    { role: "COORDINATION", temporary: false, foreign: true, cookie, status: 403 },
  ]) {
    const fixture = httpFixture(scenario.role, "ACTIVE", scenario.temporary);
    const editionId = scenario.foreign ? randomUUID() : fixture.editionId;
    const app = await createApp(fixture.client, origin);
    try {
      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/editions/${editionId}/children/${childId}`,
        headers: { cookie: scenario.cookie, origin },
      });
      expect(response.statusCode).toBe(scenario.status);
      expect(fixture.findUnique).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});

test("edição encerrada não exclui a criança", async () => {
  const childId = randomUUID();
  const closed = httpFixture("COORDINATION", "CLOSED");
  const app = await createApp(closed.client, origin);
  try {
    const response = await app.inject({
      method: "DELETE",
      url: `/api/v1/editions/${closed.editionId}/children/${childId}`,
      headers: { cookie, origin },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toMatch(/encerrada/);
    expect(closed.findUnique).not.toHaveBeenCalled();
  } finally { await app.close(); }
});

test("coordenação autorizada só exclui a criança informada", async () => {
  const fixture = httpFixture();
  fixture.findUnique.mockResolvedValue(null);
  const childId = randomUUID();
  const app = await createApp(fixture.client, origin);
  try {
    const response = await app.inject({
      method: "DELETE",
      url: `/api/v1/editions/${fixture.editionId}/children/${childId}`,
      headers: { cookie, origin },
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe("Criança não encontrada.");
    expect(fixture.findUnique).toHaveBeenCalledOnce();
    expect(fixture.findUnique.mock.calls[0][0].where).toEqual({ id: childId });
  } finally { await app.close(); }
});
