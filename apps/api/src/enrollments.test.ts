import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "./generated/client.js";
import { acessoDeTeste } from "./acesso-teste.js";
import { createApp } from "./app.js";

const editionId = randomUUID();
const anotherEditionId = randomUUID();
const origin = "http://localhost:5173";

function fixture(role = "COORDINATION", mustChangePassword = false) {
  const findMany = vi.fn().mockResolvedValue([]);
  const findFirst = vi.fn().mockResolvedValue(null);
  const edition = { id: editionId, status: "ACTIVE", name: "Edição", year: 2027,
    startDate: new Date("2027-01-16"), endDate: new Date("2027-01-31"), ageReferenceDate: new Date("2027-01-16") };
  const acesso = acessoDeTeste(role, editionId, edition);
  const db = {
    session: { findUnique: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60000),
      user: { id: "user", username: "coord", active: true, mustChangePassword, volunteerId: "volunteer", volunteer: { fullName: "Coordenação" } } }) },
    ...acesso,
    editionAssignment: { findFirst: vi.fn().mockImplementation(async ({ where }) =>
      where.editionId === editionId ? { role, teamId: null, classroomId: role === "CLASS_COORDINATOR" ? "room" : null, edition } : null) },
    enrollment: { findMany, findFirst },
  };
  return { db, findMany, findFirst, client: db as unknown as PrismaClient };
}
const cookie = `colonia_session=${"a".repeat(43)}`;

test("enrollment list denies anonymous, temporary-password, unrelated roles and editions", async () => {
  for (const scenario of [
    { role: "COORDINATION", temporary: false, edition: editionId, cookie: "", status: 401 },
    { role: "COORDINATION", temporary: true, edition: editionId, cookie, status: 403 },
    { role: "RECREATION", temporary: false, edition: editionId, cookie, status: 403 },
    { role: "KITCHEN", temporary: false, edition: editionId, cookie, status: 403 },
    { role: "PURCHASING", temporary: false, edition: editionId, cookie, status: 403 },
    { role: "FINANCE", temporary: false, edition: editionId, cookie, status: 403 },
    { role: "REGISTRATION", temporary: false, edition: editionId, cookie, status: 403 },
    { role: "COORDINATION", temporary: false, edition: anotherEditionId, cookie, status: 403 },
  ]) {
    const { client, findMany } = fixture(scenario.role, scenario.temporary);
    const app = await createApp(client, origin);
    try {
      const response = await app.inject({ method: "GET", url: `/api/v1/editions/${scenario.edition}/enrollments`,
        headers: { cookie: scenario.cookie } });
      expect(response.statusCode).toBe(scenario.status);
      expect(findMany).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});

test("coordination receives bounded pages with minimal child data", async () => {
  for (const role of ["COORDINATION"]) {
    const { client, findMany } = fixture(role);
    const rows = Array.from({ length: 26 }, () => ({ id: randomUUID(), status: "WAITLISTED",
      registeredAt: new Date(), child: { fullName: "Criança de teste" }, classroom: null }));
    findMany.mockResolvedValue(rows);
    const app = await createApp(client, origin);
    try {
      const response = await app.inject({ method: "GET", url: `/api/v1/editions/${editionId}/enrollments`, headers: { cookie } });
      expect(response.statusCode).toBe(200);
      expect(response.json().items).toHaveLength(25);
      expect(response.json().nextCursor).toBe(rows[24].id);
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { editionId }, take: 26,
        select: { id: true, status: true, registeredAt: true,
          child: { select: { fullName: true } }, classroom: { select: { name: true } } } }));
    } finally { await app.close(); }
  }
});

test("cursor must belong to the authorized edition; foreign and invalid cursors are rejected", async () => {
  const { client, findMany, findFirst } = fixture();
  const app = await createApp(client, origin);
  const cursor = randomUUID();
  try {
    const url = `/api/v1/editions/${editionId}/enrollments`;
    expect((await app.inject({ method: "GET", url: `${url}?cursor=${cursor}`, headers: { cookie } })).statusCode).toBe(400);
    expect(findFirst).toHaveBeenCalledWith({ where: { id: cursor, editionId }, select: { id: true } });
    expect(findMany).not.toHaveBeenCalled();
    expect((await app.inject({ method: "GET", url: `${url}?cursor=invalid`, headers: { cookie } })).statusCode).toBe(400);
    findFirst.mockResolvedValue({ id: cursor });
    expect((await app.inject({ method: "GET", url: `${url}?cursor=${cursor}`, headers: { cookie } })).statusCode).toBe(200);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ cursor: { id: cursor }, skip: 1, where: { editionId } }));
  } finally { await app.close(); }
});

test("login accepts only the configured origin before processing credentials", async () => {
  const { client, db } = fixture();
  const app = await createApp(client, origin);
  try {
    for (const [requestOrigin, status] of [[origin, 400], ["http://localhost:5177", 403]] as const) {
      const response = await app.inject({ method: "POST", url: "/api/v1/auth/login", headers: { origin: requestOrigin }, payload: {} });
      expect(response.statusCode).toBe(status);
    }
    expect(db.session.findUnique).not.toHaveBeenCalled();
  } finally { await app.close(); }
});
