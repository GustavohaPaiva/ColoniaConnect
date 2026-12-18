import { expect, test, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "./generated/client.js";
import { acessoDeTeste } from "./acesso-teste.js";
import { createApp } from "./app.js";
import { confirmChildEnrollment } from "./enrollment-flow.js";
import { HttpError } from "./http.js";

const reference = new Date("2027-01-16T00:00:00.000Z");
const actorId = randomUUID();

type Status = "WAITLISTED" | "RESERVED" | "CONFIRMED" | "CANCELLED";
type Row = {
  id: string;
  editionId: string;
  childId: string;
  classroomId: string | null;
  status: Status;
  birthDate: Date;
  registeredAt: Date;
  editionStatus: "ACTIVE" | "CLOSED";
  ageReferenceDate: Date;
};
type Room = {
  id: string;
  editionId: string;
  ageGroup: string;
  name: string;
  capacity: number;
  minAge: number | null;
  maxAge: number | null;
};

function row(partial: Partial<Row> & Pick<Row, "editionId" | "childId">): Row {
  return {
    id: partial.id ?? randomUUID(),
    editionId: partial.editionId,
    childId: partial.childId,
    classroomId: partial.classroomId ?? null,
    status: partial.status ?? "WAITLISTED",
    birthDate: partial.birthDate ?? new Date("2021-01-16T00:00:00.000Z"),
    registeredAt: partial.registeredAt ?? new Date("2026-11-01T12:00:00.000Z"),
    editionStatus: partial.editionStatus ?? "ACTIVE",
    ageReferenceDate: partial.ageReferenceDate ?? reference,
  };
}

function memory(rows: Row[], rooms: Room[]) {
  const audits: Array<Record<string, string | null>> = [];
  const enrollmentCreates: unknown[] = [];
  const childUpdates: unknown[] = [];
  let transactions = 0;
  const tx = {
    enrollment: {
      findFirst: async ({ where, select }: { where: { id: string; editionId?: string }; select?: { status: boolean } }) => {
        const found = rows.find((item) => item.id === where.id && (where.editionId == null || item.editionId === where.editionId));
        if (!found) return null;
        if (select) return { status: found.status, classroomId: found.classroomId };
        return {
          ...found,
          child: { birthDate: found.birthDate },
          edition: { status: found.editionStatus, ageReferenceDate: found.ageReferenceDate },
        };
      },
      findMany: async ({ where }: { where: { editionId: string; status: Status } }) => rows
        .filter((item) => item.editionId === where.editionId && item.status === where.status)
        .sort((a, b) => a.registeredAt.getTime() - b.registeredAt.getTime() || a.id.localeCompare(b.id))
        .map((item) => ({ ...item, child: { birthDate: item.birthDate } })),
      count: async ({ where }: { where: { editionId: string; classroomId: string; status: { in: Status[] } } }) => rows.filter((item) =>
        item.editionId === where.editionId && item.classroomId === where.classroomId && where.status.in.includes(item.status)).length,
      updateMany: async ({ where, data }: { where: { id: string; editionId: string; status: Status }; data: { status?: Status; classroomId?: string } }) => {
        const matches = rows.filter((item) => item.id === where.id && item.editionId === where.editionId && item.status === where.status);
        for (const item of matches) {
          if (data.status) item.status = data.status;
          if (data.classroomId) item.classroomId = data.classroomId;
        }
        return { count: matches.length };
      },
      create: async (data: unknown) => {
        enrollmentCreates.push(data);
        throw new Error("não cria matrícula");
      },
    },
    child: {
      update: async (data: unknown) => {
        childUpdates.push(data);
        throw new Error("não altera a criança");
      },
    },
    auditLog: { create: async ({ data }: { data: Record<string, string | null> }) => { audits.push(data); } },
    $queryRaw: async (_query: TemplateStringsArray, classroomId: string, editionId: string) => {
      const room = rooms.find((item) => item.id === classroomId && item.editionId === editionId);
      return room ? [{ id: room.id, capacity: room.capacity, min_age: room.minAge, max_age: room.maxAge }] : [];
    },
  };
  const db = {
    enrollment: {
      findUnique: async ({ where }: { where: { editionId_childId: { editionId: string; childId: string } } }) => {
        const key = where.editionId_childId;
        const found = rows.find((item) => item.editionId === key.editionId && item.childId === key.childId);
        if (!found) return null;
        return {
          ...found,
          child: { birthDate: found.birthDate },
          edition: { status: found.editionStatus, ageReferenceDate: found.ageReferenceDate },
        };
      },
    },
    classroom: {
      findMany: async ({ where }: { where: { editionId: string } }) => rooms
        .filter((item) => item.editionId === where.editionId)
        .map((item) => ({ id: item.id, name: item.name, minAge: item.minAge, maxAge: item.maxAge })),
    },
    $transaction: async (run: (client: typeof tx) => Promise<void>) => {
      transactions += 1;
      return run(tx);
    },
  } as unknown as PrismaClient;
  return { db, audits, enrollmentCreates, childUpdates, transactions: () => transactions };
}

function room(partial: Partial<Room> & Pick<Room, "id" | "editionId" | "ageGroup">): Room {
  return { capacity: 20, name: partial.ageGroup, minAge: Number(partial.ageGroup), maxAge: Number(partial.ageGroup), ...partial };
}

async function confirm(rows: Row[], rooms: Room[], editionId: string, childId: string) {
  const state = memory(rows, rooms);
  await confirmChildEnrollment(state.db, { editionId, childId, actorId });
  return state;
}

async function rejection(rows: Row[], rooms: Room[], editionId: string, childId: string) {
  const state = memory(rows, rooms);
  try {
    await confirmChildEnrollment(state.db, { editionId, childId, actorId });
    return { error: null, state };
  } catch (error) {
    return { error, state };
  }
}

test("confirma a matrícula que já está na turma da idade e não cria outro vínculo", async () => {
  const editionId = randomUUID();
  const otherEditionId = randomUUID();
  const childId = randomUUID();
  const six = randomUUID();
  const enrollment = row({ editionId, childId, classroomId: six, birthDate: new Date("2021-01-16T00:00:00.000Z") });
  const previous = row({ editionId: otherEditionId, childId, classroomId: randomUUID(), status: "CONFIRMED", birthDate: enrollment.birthDate });
  const before = { id: enrollment.id, birthDate: enrollment.birthDate.toISOString() };
  const state = await confirm([enrollment, previous], [room({ id: six, editionId, ageGroup: "6" })], editionId, childId);

  expect(enrollment.status).toBe("CONFIRMED");
  expect(enrollment.classroomId).toBe(six);
  expect(enrollment.id).toBe(before.id);
  expect(enrollment.birthDate.toISOString()).toBe(before.birthDate);
  expect(previous.status).toBe("CONFIRMED");
  expect(previous.classroomId).not.toBe(six);
  expect(state.enrollmentCreates).toEqual([]);
  expect(state.childUpdates).toEqual([]);
  expect(state.audits).toEqual([{ actorId, editionId, action: "enrollment.confirmed", targetId: enrollment.id }]);
});

test("a segunda confirmação da mesma matrícula não grava de novo", async () => {
  const editionId = randomUUID();
  const childId = randomUUID();
  const six = randomUUID();
  const enrollment = row({ editionId, childId, classroomId: six, status: "CONFIRMED" });
  const state = await confirm([enrollment], [room({ id: six, editionId, ageGroup: "6" })], editionId, childId);
  expect(enrollment.status).toBe("CONFIRMED");
  expect(enrollment.classroomId).toBe(six);
  expect(state.transactions()).toBe(0);
  expect(state.audits).toEqual([]);
});

test("sem turma da idade a confirmação não altera a matrícula", async () => {
  const editionId = randomUUID();
  const childId = randomUUID();
  const eight = randomUUID();
  const enrollment = row({ editionId, childId, classroomId: null, birthDate: new Date("2021-01-16T00:00:00.000Z") });
  const { error, state } = await rejection([enrollment], [room({ id: eight, editionId, ageGroup: "8" })], editionId, childId);
  expect(error).toMatchObject({ statusCode: 409, message: "Não há turma correspondente a esta idade nesta edição. Configure a turma antes de confirmar a matrícula." });
  expect(enrollment.status).toBe("WAITLISTED");
  expect(enrollment.classroomId).toBeNull();
  expect(state.transactions()).toBe(0);
  expect(state.audits).toEqual([]);
});

test("turma incompatível com a idade impede a confirmação e permanece vinculada", async () => {
  const editionId = randomUUID();
  const childId = randomUUID();
  const six = randomUUID();
  const eight = randomUUID();
  const enrollment = row({
    editionId, childId, classroomId: eight, birthDate: new Date("2021-01-16T00:00:00.000Z"),
  });
  const { error, state } = await rejection(
    [enrollment],
    [room({ id: six, editionId, ageGroup: "6" }), room({ id: eight, editionId, ageGroup: "8" })],
    editionId,
    childId,
  );
  expect(error).toMatchObject({ statusCode: 409 });
  expect((error as HttpError).message).toMatch(/não corresponde à idade/);
  expect(enrollment.status).toBe("WAITLISTED");
  expect(enrollment.classroomId).toBe(eight);
  expect(state.transactions()).toBe(0);
});

test("matrícula sem turma entra na turma da idade junto com a confirmação", async () => {
  const editionId = randomUUID();
  const childId = randomUUID();
  const seven = randomUUID();
  const enrollment = row({ editionId, childId, classroomId: null, birthDate: new Date("2020-01-16T00:00:00.000Z") });
  await confirm([enrollment], [room({ id: seven, editionId, ageGroup: "7" })], editionId, childId);
  expect(enrollment.status).toBe("CONFIRMED");
  expect(enrollment.classroomId).toBe(seven);
});

test("a vaga segue a ordem de chegada e a capacidade da turma", async () => {
  const editionId = randomUUID();
  const six = randomUUID();
  const rooms = [room({ id: six, editionId, ageGroup: "6", capacity: 1 })];
  const first = row({ editionId, childId: randomUUID(), classroomId: six, registeredAt: new Date("2026-11-01T12:00:00.000Z") });
  const second = row({ editionId, childId: randomUUID(), classroomId: six, registeredAt: new Date("2026-11-02T12:00:00.000Z") });

  const skipped = await rejection([first, second], rooms, editionId, second.childId);
  expect(skipped.error).toMatchObject({ statusCode: 409, message: "A vaga deve ser confirmada para a primeira criança da fila desta turma." });
  expect(second.status).toBe("WAITLISTED");
  expect(first.status).toBe("WAITLISTED");

  await confirm([first, second], rooms, editionId, first.childId);
  expect(first.status).toBe("CONFIRMED");
  expect(first.classroomId).toBe(six);

  const blocked = await rejection([first, second], rooms, editionId, second.childId);
  expect(blocked.error).toMatchObject({ statusCode: 409, message: "Não há vaga disponível nesta turma." });
  expect(second.status).toBe("WAITLISTED");
  expect(second.classroomId).toBe(six);
});

test("uma turma só de 5 anos recebe quem tem 5 e recusa quem tem 4, sem usar a faixa antiga", async () => {
  const editionId = randomUUID();
  const otherEditionId = randomUUID();
  const cinco = randomUUID();
  const rooms = [
    room({ id: cinco, editionId, ageGroup: "rotulo", name: "5 anos", minAge: 5, maxAge: 5 }),
    room({ id: randomUUID(), editionId: otherEditionId, ageGroup: "4", name: "4 anos", minAge: 4, maxAge: 4 }),
  ];
  const dentro = row({ editionId, childId: randomUUID(), classroomId: null, birthDate: new Date("2022-01-16T00:00:00.000Z") });
  await confirm([dentro], rooms, editionId, dentro.childId);
  expect(dentro.status).toBe("CONFIRMED");
  expect(dentro.classroomId).toBe(cinco);

  const fora = row({ editionId, childId: randomUUID(), classroomId: null, birthDate: new Date("2023-01-16T00:00:00.000Z") });
  const rejeitada = await rejection([fora], rooms, editionId, fora.childId);
  expect(rejeitada.error).toMatchObject({ statusCode: 409, message: "Não há turma correspondente a esta idade nesta edição. Configure a turma antes de confirmar a matrícula." });
  expect(fora.status).toBe("WAITLISTED");
  expect(fora.classroomId).toBeNull();
});

test("faixas diferentes por edição e turmas sobrepostas não escolhem nem movem uma matrícula já vinculada", async () => {
  const primeira = randomUUID();
  const segunda = randomUUID();
  const cinco = randomUUID();
  const grupo = randomUUID();
  const seisSete = randomUUID();
  const rooms = [
    room({ id: cinco, editionId: primeira, ageGroup: "5", name: "5 anos", minAge: 5, maxAge: 5 }),
    room({ id: grupo, editionId: primeira, ageGroup: "grupo", name: "Grupo", minAge: 5, maxAge: 6 }),
    room({ id: seisSete, editionId: segunda, ageGroup: "6-7", name: "6 e 7 anos", minAge: 6, maxAge: 7 }),
  ];
  const sobreposta = row({ editionId: primeira, childId: randomUUID(), classroomId: null, birthDate: new Date("2022-01-16T00:00:00.000Z") });
  const conflito = await rejection([sobreposta], rooms, primeira, sobreposta.childId);
  expect((conflito.error as HttpError).message).toMatch(/Há mais de uma turma compatível com 5 anos/);
  expect(sobreposta.classroomId).toBeNull();
  expect(sobreposta.status).toBe("WAITLISTED");

  const vinculada = row({ editionId: primeira, childId: randomUUID(), classroomId: cinco, birthDate: new Date("2022-01-16T00:00:00.000Z") });
  await confirm([vinculada], rooms, primeira, vinculada.childId);
  expect(vinculada.status).toBe("CONFIRMED");
  expect(vinculada.classroomId).toBe(cinco);

  const quatroAnos = row({ editionId: primeira, childId: randomUUID(), classroomId: cinco, birthDate: new Date("2023-01-16T00:00:00.000Z") });
  const mantida = await rejection([quatroAnos], rooms, primeira, quatroAnos.childId);
  expect((mantida.error as HttpError).message).toMatch(/não corresponde à idade/);
  expect(quatroAnos.status).toBe("WAITLISTED");
  expect(quatroAnos.classroomId).toBe(cinco);

  const sete = row({ editionId: segunda, childId: randomUUID(), classroomId: null, birthDate: new Date("2020-01-16T00:00:00.000Z") });
  await confirm([sete], rooms, segunda, sete.childId);
  expect(sete.classroomId).toBe(seisSete);
  expect(sete.status).toBe("CONFIRMED");
});

test("confirmação não alcança matrícula de outra edição, edição encerrada ou situação diferente", async () => {
  const editionId = randomUUID();
  const otherEditionId = randomUUID();
  const childId = randomUUID();
  const six = randomUUID();
  const enrollment = row({ editionId: otherEditionId, childId, classroomId: six });
  const missing = await rejection([enrollment], [room({ id: six, editionId, ageGroup: "6" })], editionId, childId);
  expect(missing.error).toMatchObject({ statusCode: 404, message: "Esta criança não está matriculada nesta edição." });
  expect(enrollment.status).toBe("WAITLISTED");

  const closed = row({ editionId, childId, classroomId: six, editionStatus: "CLOSED" });
  const closedResult = await rejection([closed], [room({ id: six, editionId, ageGroup: "6" })], editionId, childId);
  expect(closedResult.error).toMatchObject({ statusCode: 409, message: "Esta edição está encerrada e não pode ser alterada." });
  expect(closed.status).toBe("WAITLISTED");

  const reserved = row({ editionId, childId: randomUUID(), classroomId: six, status: "RESERVED" });
  const reservedResult = await rejection([reserved], [room({ id: six, editionId, ageGroup: "6" })], editionId, reserved.childId);
  expect(reservedResult.error).toMatchObject({ statusCode: 409, message: "Esta inscrição não pode ser confirmada." });
  expect(reserved.status).toBe("RESERVED");
});

const origin = "http://localhost:5173";
const cookie = `colonia_session=${"a".repeat(43)}`;

function httpFixture(role = "COORDINATION", editionStatus = "ACTIVE", mustChangePassword = false) {
  const editionId = randomUUID();
  const findUnique = vi.fn();
  const edition = {
    id: editionId, status: editionStatus, name: "Edição", year: 2027,
    startDate: reference, endDate: reference, ageReferenceDate: reference,
  };
  const acesso = acessoDeTeste(role, editionId, edition);
  const db = {
    session: { findUnique: vi.fn().mockResolvedValue({ expiresAt: new Date(Date.now() + 60000),
      user: { id: "user", username: "coord", active: true, mustChangePassword, volunteerId: "volunteer", volunteer: { fullName: "Coordenação" } } }) },
    ...acesso,
    editionAssignment: { findFirst: vi.fn().mockImplementation(async ({ where }) =>
      where.editionId === editionId ? { role, teamId: null, classroomId: role === "CLASS_COORDINATOR" ? "room" : null, edition } : null) },
    enrollment: { findUnique },
  };
  return { editionId, findUnique, client: db as unknown as PrismaClient };
}

test("a confirmação exige enrollments:manage e não consulta a matrícula sem autorização", async () => {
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
        method: "POST",
        url: `/api/v1/editions/${editionId}/children/${childId}/confirmation`,
        headers: { cookie: scenario.cookie, origin, "content-type": "application/json" },
        payload: {},
      });
      expect(response.statusCode).toBe(scenario.status);
      expect(fixture.findUnique).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});

test("edição encerrada não confirma a matrícula", async () => {
  const childId = randomUUID();
  const closed = httpFixture("COORDINATION", "CLOSED");
  const app = await createApp(closed.client, origin);
  try {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/editions/${closed.editionId}/children/${childId}/confirmation`,
      headers: { cookie, origin, "content-type": "application/json" },
      payload: {},
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().message).toMatch(/encerrada/);
    expect(closed.findUnique).not.toHaveBeenCalled();
  } finally { await app.close(); }
});

test("coordenação autorizada confirma somente a criança da edição informada", async () => {
  const fixture = httpFixture();
  fixture.findUnique.mockResolvedValue(null);
  const childId = randomUUID();
  const app = await createApp(fixture.client, origin);
  try {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/editions/${fixture.editionId}/children/${childId}/confirmation`,
      headers: { cookie, origin, "content-type": "application/json" },
      payload: {},
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe("Esta criança não está matriculada nesta edição.");
    expect(fixture.findUnique).toHaveBeenCalledOnce();
    expect(fixture.findUnique.mock.calls[0][0].where.editionId_childId).toEqual({ editionId: fixture.editionId, childId });
  } finally { await app.close(); }
});
