import { expect, test, vi } from "vitest";
import type { PrismaClient } from "./generated/client.js";
import { createApp } from "./app.js";

const origin = "http://localhost:5173";
const edicaoId = "11111111-1111-4111-8111-111111111111";
const vaziaId = "22222222-2222-4222-8222-222222222222";
const diasId = "33333333-3333-4333-8333-333333333333";
const limpaId = "44444444-4444-4444-8444-444444444444";
const ausenteId = "55555555-5555-4555-8555-555555555555";
const cookie = `colonia_session=${"a".repeat(43)}`;
const headers = { cookie, origin, "content-type": "application/json" };

function contagem(parcial: Record<string, number> = {}) {
  return {
    assignments: 0, classrooms: 0, teams: 0, enrollments: 0, calls: 0, activities: 0, conflicts: 0,
    tasks: 0, operatingDays: 0, staffAttendance: 0, visitors: 0, menus: 0, ledger: 0, purchases: 0,
    sponsors: 0, notifications: 0, auditLogs: 0, diaryEntries: 0,
    participations: 0, permissions: 0, volunteerNotes: 0, ...parcial,
  };
}

function banco() {
  let coordenacao = true;
  let cargoPermanente = false;
  let diasDoRascunho: Array<{ date: Date }> = [];
  let atividades: Array<{ date: Date }> = [];
  let atribuicoes: Array<{ date: Date }> = [];
  const editionCreate = vi.fn(async () => ({ id: "created-id" }));
  const editionDelete = vi.fn(async () => ({ id: limpaId }));
  const editionUpdate = vi.fn(async () => ({ id: diasId }));
  const dayUpsert = vi.fn(async () => ({ editionId: diasId }));
  const assignmentCreate = vi.fn(async () => ({ id: "assignment-id" }));
  const accessCreate = vi.fn(async () => ({ editionId: "created-id", volunteerId: "volunteer-1" }));
  const staffChanges = vi.fn(async () => 0);
  const historica = {
    id: edicaoId,
    name: "Colônia 2024",
    year: 2024,
    status: "CLOSED",
    startDate: new Date("2024-01-01T00:00:00.000Z"),
    endDate: new Date("2024-12-31T00:00:00.000Z"),
    ageReferenceDate: new Date("2024-01-09T00:00:00.000Z"),
    operatingDays: [
      { date: new Date("2024-01-13T00:00:00.000Z") },
      { date: new Date("2024-01-14T00:00:00.000Z") },
    ],
    _count: contagem({ enrollments: 2, classrooms: 1, assignments: 1, operatingDays: 2 }),
  };
  const semDias = {
    id: vaziaId,
    name: "Sem dias",
    year: 2025,
    status: "DRAFT",
    startDate: new Date("2025-01-01T00:00:00.000Z"),
    endDate: new Date("2025-12-31T00:00:00.000Z"),
    ageReferenceDate: new Date("2025-01-09T00:00:00.000Z"),
    operatingDays: [],
    _count: contagem({ assignments: 1 }),
  };
  const rascunho = {
    id: diasId,
    name: "Colônia de Férias",
    year: 2027,
    status: "DRAFT",
    startDate: new Date("2027-01-01T00:00:00.000Z"),
    endDate: new Date("2027-12-31T00:00:00.000Z"),
    ageReferenceDate: new Date("2027-01-09T00:00:00.000Z"),
    _count: contagem(),
  };
  const limpa = {
    id: limpaId,
    name: "Rascunho vazio",
    year: 2026,
    status: "DRAFT",
    startDate: new Date("2026-01-01T00:00:00.000Z"),
    endDate: new Date("2026-12-31T00:00:00.000Z"),
    ageReferenceDate: new Date("2026-01-10T00:00:00.000Z"),
    _count: contagem(),
  };
  const db = {
    session: {
      findUnique: vi.fn(async () => ({
        expiresAt: new Date(Date.now() + 60_000),
        user: {
          id: "user-1",
          username: "coord",
          active: true,
          mustChangePassword: false,
          volunteerId: "volunteer-1",
          volunteer: { fullName: "Coordenação" },
        },
      })),
    },
    user: {
      findUnique: vi.fn(async () => ({ generalCoordination: cargoPermanente, active: true })),
    },
    editionAssignment: {
      findFirst: vi.fn(async ({ where }: { where?: { role?: string } }) => (
        where?.role === "COORDINATION" && coordenacao ? { editionId: historica.id } : null
      )),
      create: assignmentCreate,
    },
    editionAccess: {
      findFirst: vi.fn(async ({ where }: { where?: { kind?: string; volunteerId?: string } }) => (
        coordenacao && where?.kind === "COORDINATION" && (!where.volunteerId || where.volunteerId === "volunteer-1")
          ? { editionId: historica.id, volunteerId: "volunteer-1" }
          : null
      )),
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async ({ where }: { where?: { kind?: string; volunteerId?: string } } = {}) => (
        coordenacao && where?.kind === "COORDINATION" && !where.volunteerId ? [{ volunteerId: "volunteer-1" }] : []
      )),
      create: accessCreate,
      deleteMany: vi.fn(async () => ({ count: 1 })),
    },
    edition: {
      findMany: vi.fn(async () => [historica, semDias]),
      findFirst: vi.fn(async ({ where }: { where?: { name?: string } }) => where?.name === "Repetida" ? { id: "dup" } : null),
      findUnique: vi.fn(async ({ where }: { where?: { id?: string } }) => {
        if (where?.id === diasId) return rascunho;
        if (where?.id === vaziaId) return semDias;
        if (where?.id === limpaId) return limpa;
        if (where?.id === edicaoId) return historica;
        return null;
      }),
      create: editionCreate,
      update: editionUpdate,
      delete: editionDelete,
    },
    editionOperatingDay: {
      findMany: vi.fn(async ({ where }: { where?: { editionId?: string } } = {}) => {
        if (where?.editionId === diasId) return diasDoRascunho;
        if (where?.editionId === edicaoId) return historica.operatingDays;
        return [];
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      upsert: dayUpsert,
    },
    activity: {
      findMany: vi.fn(async () => atividades),
    },
    presentationAssignment: {
      findMany: vi.fn(async () => atribuicoes),
    },
    attendanceCall: {
      findMany: vi.fn(async () => []),
    },
    classroomDiaryEntry: {
      findMany: vi.fn(async () => []),
    },
    dailyMenu: {
      findMany: vi.fn(async () => []),
    },
    attendance: {
      findMany: vi.fn(async () => []),
    },
    staffAttendance: {
      findMany: vi.fn(async () => []),
    },
    visitorDay: {
      findMany: vi.fn(async () => []),
    },
    staffAttendanceChange: {
      count: staffChanges,
    },
    $transaction: vi.fn(async (action: (tx: unknown) => Promise<unknown>) => action(db)),
  };
  return {
    db: db as unknown as PrismaClient,
    editionCreate,
    editionDelete,
    editionUpdate,
    dayUpsert,
    assignmentCreate,
    accessCreate,
    staffChanges,
    definirCoordenacao: (valor: boolean) => { coordenacao = valor; },
    definirCargoPermanente: (valor: boolean) => { cargoPermanente = valor; },
    definirDiasRascunho: (dias: Array<{ date: Date }>) => { diasDoRascunho = dias; },
    definirAtividades: (rows: Array<{ date: Date }>) => { atividades = rows; },
    definirAtribuicoes: (rows: Array<{ date: Date }>) => { atribuicoes = rows; },
  };
}

test("edition catalog returns stored operating days and keeps historical names", async () => {
  const contexto = banco();
  const app = await createApp(contexto.db, origin);
  try {
    const lista = await app.inject({ method: "GET", url: "/api/v1/editions", headers: { cookie } });
    expect(lista.statusCode).toBe(200);
    expect(lista.json()).toEqual([
      expect.objectContaining({
        name: "Colônia 2024",
        year: 2024,
        operatingDays: ["2024-01-13", "2024-01-14"],
      }),
      expect.objectContaining({
        name: "Sem dias",
        year: 2025,
        operatingDays: [],
      }),
    ]);
    expect(lista.json()[0].operatingDays).toHaveLength(2);

    const detalhe = await app.inject({ method: "GET", url: `/api/v1/editions/${edicaoId}`, headers: { cookie } });
    expect(detalhe.statusCode).toBe(200);
    expect(detalhe.json()).toMatchObject({
      name: "Colônia 2024",
      operatingDays: ["2024-01-13", "2024-01-14"],
    });
    expect(detalhe.json()).not.toHaveProperty("canDelete");
    expect(detalhe.json()).not.toHaveProperty("deleteBlockedReason");
  } finally {
    await app.close();
  }
});

test("creating an edition assigns Colônia de Férias and rejects years outside 2000–2100", async () => {
  const contexto = banco();
  const app = await createApp(contexto.db, origin);
  try {
    for (const year of [1999, 2101, 2027.5]) {
      const resposta = await app.inject({ method: "POST", url: "/api/v1/editions", headers, payload: { year } });
      expect(resposta.statusCode).toBe(400);
      expect(resposta.json().message).toMatch(/2000 e 2100|ano inteiro/);
    }
    const nomeCurto = await app.inject({
      method: "POST", url: "/api/v1/editions", headers, payload: { year: 2028, name: "Oi" },
    });
    expect(nomeCurto.statusCode).toBe(400);
    expect(contexto.editionCreate).not.toHaveBeenCalled();

    const comNome = await app.inject({
      method: "POST", url: "/api/v1/editions", headers, payload: { year: 2028, name: " Outro nome " },
    });
    expect(comNome.statusCode).toBe(201);
    expect(contexto.editionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: "Outro nome", year: 2028 }),
    });

    const repetida = await app.inject({
      method: "POST", url: "/api/v1/editions", headers, payload: { year: 2028, name: "Repetida" },
    });
    expect(repetida.statusCode).toBe(409);
    expect(repetida.json().message).toMatch(/já existe/i);

    const criada = await app.inject({ method: "POST", url: "/api/v1/editions", headers, payload: { year: 2028 } });
    expect(criada.statusCode).toBe(201);
    expect(criada.json()).toEqual({ id: "created-id" });
    expect(contexto.editionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Colônia de Férias",
        year: 2028,
        startDate: new Date("2028-01-01T00:00:00.000Z"),
        endDate: new Date("2028-12-31T00:00:00.000Z"),
        ageReferenceDate: new Date("2028-01-09T00:00:00.000Z"),
      }),
    });
    expect(contexto.accessCreate).toHaveBeenCalledWith({
      data: { editionId: "created-id", volunteerId: "volunteer-1", kind: "COORDINATION", active: true },
    });
    expect(contexto.assignmentCreate).not.toHaveBeenCalled();

    for (const year of [2000, 2100]) {
      contexto.editionCreate.mockClear();
      const limite = await app.inject({ method: "POST", url: "/api/v1/editions", headers, payload: { year } });
      expect(limite.statusCode).toBe(201);
      expect(contexto.editionCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({ name: "Colônia de Férias", year }),
      });
    }

    contexto.definirCoordenacao(false);
    contexto.editionCreate.mockClear();
    const negado = await app.inject({ method: "POST", url: "/api/v1/editions", headers, payload: { year: 2029 } });
    expect(negado.statusCode).toBe(403);
    expect(contexto.editionCreate).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

test("permanent coordination does not open another edition or a closed edition", async () => {
  const contexto = banco();
  contexto.definirCoordenacao(false);
  contexto.definirCargoPermanente(true);
  const app = await createApp(contexto.db, origin);
  try {
    const encerrada = await app.inject({ method: "GET", url: `/api/v1/editions/${edicaoId}`, headers: { cookie } });
    expect(encerrada.statusCode).toBe(403);
    const outra = await app.inject({ method: "GET", url: `/api/v1/editions/${diasId}/classrooms`, headers: { cookie } });
    expect(outra.statusCode).toBe(403);
    const operacaoEncerrada = await app.inject({ method: "GET", url: `/api/v1/editions/${edicaoId}/classrooms`, headers: { cookie } });
    expect(operacaoEncerrada.statusCode).toBe(403);
    const criada = await app.inject({ method: "POST", url: "/api/v1/editions", headers, payload: { year: 2031, name: "Próxima edição" } });
    expect(criada.statusCode).toBe(201);
    expect(contexto.editionCreate).toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

test("edition deletion keeps historical and linked records and removes only an empty draft", async () => {
  const contexto = banco();
  const app = await createApp(contexto.db, origin);
  try {
    const encerrada = await app.inject({ method: "DELETE", url: `/api/v1/editions/${edicaoId}`, headers: { cookie, origin } });
    expect(encerrada.statusCode).toBe(409);
    expect(encerrada.json().message).toMatch(/histórico/);
    expect(contexto.editionDelete).not.toHaveBeenCalled();

    const vinculada = await app.inject({ method: "DELETE", url: `/api/v1/editions/${vaziaId}`, headers: { cookie, origin } });
    expect(vinculada.statusCode).toBe(409);
    expect(vinculada.json().message).toMatch(/1 atribuição/);
    expect(contexto.editionDelete).not.toHaveBeenCalled();

    contexto.staffChanges.mockResolvedValueOnce(2);
    const comHistoricoDeEquipe = await app.inject({ method: "DELETE", url: `/api/v1/editions/${limpaId}`, headers: { cookie, origin } });
    expect(comHistoricoDeEquipe.statusCode).toBe(409);
    expect(comHistoricoDeEquipe.json().message).toMatch(/alterações de presença da equipe/);
    expect(contexto.editionDelete).not.toHaveBeenCalled();

    const limpa = await app.inject({ method: "DELETE", url: `/api/v1/editions/${limpaId}`, headers: { cookie, origin } });
    expect(limpa.statusCode).toBe(204);
    expect(contexto.editionDelete).toHaveBeenCalledWith({ where: { id: limpaId } });

    const ausente = await app.inject({ method: "DELETE", url: `/api/v1/editions/${ausenteId}`, headers: { cookie, origin } });
    expect(ausente.statusCode).toBe(404);

    contexto.definirCoordenacao(false);
    contexto.editionDelete.mockClear();
    const negado = await app.inject({ method: "DELETE", url: `/api/v1/editions/${limpaId}`, headers: { cookie, origin } });
    expect(negado.statusCode).toBe(403);
    expect(contexto.editionDelete).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

test("operating days stay inside the edition year, allow every weekday, and keep days that already have history", async () => {
  const contexto = banco();
  const app = await createApp(contexto.db, origin);
  try {
    const encerrada = await app.inject({
      method: "PUT", url: `/api/v1/editions/${edicaoId}/operating-days`, headers, payload: { dates: ["2024-01-13"] },
    });
    expect(encerrada.statusCode).toBe(409);
    expect(contexto.dayUpsert).not.toHaveBeenCalled();

    const semana = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers, payload: { dates: ["2027-01-11"] },
    });
    expect(semana.statusCode).toBe(200);
    expect(semana.json()).toEqual({ dates: ["2027-01-11"] });
    contexto.dayUpsert.mockClear();
    contexto.editionUpdate.mockClear();

    const outroAno = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers, payload: { dates: ["2026-01-10"] },
    });
    expect(outroAno.statusCode).toBe(400);
    expect(outroAno.json().message).toMatch(/2027/);

    contexto.definirDiasRascunho([{ date: new Date("2027-01-09T00:00:00.000Z") }]);
    contexto.definirAtividades([{ date: new Date("2027-01-09T00:00:00.000Z") }]);
    const ocupado = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers, payload: { dates: [] },
    });
    expect(ocupado.statusCode).toBe(409);
    expect(ocupado.json().message).toMatch(/09\/01\/2027/);
    expect(ocupado.json().message).toMatch(/atividades/);
    expect(contexto.dayUpsert).not.toHaveBeenCalled();

    contexto.definirAtividades([]);
    contexto.definirAtribuicoes([{ date: new Date("2027-01-09T00:00:00.000Z") }]);
    const comResponsavel = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers, payload: { dates: [] },
    });
    expect(comResponsavel.statusCode).toBe(409);
    expect(comResponsavel.json().message).toMatch(/apresentações/);
    expect(comResponsavel.json().message).toMatch(/09\/01\/2027/);
    expect(contexto.dayUpsert).not.toHaveBeenCalled();

    contexto.definirDiasRascunho([]);
    contexto.definirAtividades([]);
    contexto.definirAtribuicoes([]);
    const salva = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers,
      payload: { dates: ["2027-01-10", "2027-01-09", "2027-01-09"] },
    });
    expect(salva.statusCode).toBe(200);
    expect(salva.json()).toEqual({ dates: ["2027-01-09", "2027-01-10"] });
    expect(contexto.dayUpsert).toHaveBeenCalledTimes(2);
    expect(contexto.editionUpdate).toHaveBeenCalledWith({
      where: { id: diasId },
      data: {
        startDate: new Date("2027-01-09T00:00:00.000Z"),
        endDate: new Date("2027-01-10T00:00:00.000Z"),
      },
    });

    contexto.definirCoordenacao(false);
    const negado = await app.inject({
      method: "PUT", url: `/api/v1/editions/${diasId}/operating-days`, headers, payload: { dates: ["2027-01-09"] },
    });
    expect(negado.statusCode).toBe(403);
  } finally {
    await app.close();
  }
});
