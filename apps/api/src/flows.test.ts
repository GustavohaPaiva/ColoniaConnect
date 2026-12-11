import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { connectDatabase } from "./db.js";
import { hashPassword } from "./security.js";

const origin = "http://localhost:5173";
const integration = process.env.TEST_DATABASE_URL ? test : test.skip;

function keysOf(value: unknown, found = new Set<string>()) {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, found));
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) { found.add(key); keysOf(child, found); }
  }
  return found;
}

integration("operational rules hold across roles, capacity and closures", async () => {
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const app = await createApp(db, origin, { authMax: 200 });
  const suffix = randomUUID().slice(0, 8);
  const password = `senha-local-${suffix}-ok`;
  const passwordHash = await hashPassword(password);
  const post = (path: string, payload: object, cookie = "") => app.inject({
    method: "POST", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload,
  });
  const put = (path: string, payload: object, cookie: string) => app.inject({
    method: "PUT", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload,
  });
  const get = (path: string, cookie: string) => app.inject({ method: "GET", url: `/api/v1/${path}`, headers: { cookie } });
  async function login(username: string) {
    const response = await post("auth/login", { username, password });
    expect(response.statusCode).toBe(204);
    return String(response.headers["set-cookie"]).split(";")[0];
  }
  async function user(username: string, fullName: string) {
    return db.user.create({ data: { username: `${username}-${suffix}`, passwordHash, volunteer: { create: { fullName } } } });
  }

  try {
    const edition = await db.edition.create({ data: {
      name: `Colônia ${suffix}`, year: 2027, status: "ACTIVE",
      startDate: new Date("2027-01-16"), endDate: new Date("2027-01-31"), ageReferenceDate: new Date("2027-01-16"),
    } });
    const [coordination, roomSix, roomEight, kitchen, finance, purchasing] = await Promise.all([
      user("coord", "Coordenação Geral"), user("sala6", "Coordenador Seis"), user("sala8", "Coordenador Oito"),
      user("cozinha", "Responsável Cozinha"), user("fin", "Responsável Financeiro"), user("compras", "Responsável Compras"),
    ]);
    const coord = await login(coordination.username);
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    expect((await post(`editions/${edition.id}/structure`, {}, coord)).statusCode).toBe(204);
    const rooms = await db.classroom.findMany({ where: { editionId: edition.id } });
    const room = (ageGroup: string) => rooms.find((item) => item.ageGroup === ageGroup)!;
    const six = room("6");
    const eight = room("8");
    const twelve = room("12");
    const stage = room("estagio");
    await db.editionAssignment.createMany({ data: [
      { editionId: edition.id, volunteerId: roomSix.volunteerId, role: "CLASS_COORDINATOR", classroomId: six.id },
      { editionId: edition.id, volunteerId: roomEight.volunteerId, role: "CLASS_COORDINATOR", classroomId: eight.id },
      { editionId: edition.id, volunteerId: kitchen.volunteerId, role: "KITCHEN", teamId: (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } })).id },
      { editionId: edition.id, volunteerId: finance.volunteerId, role: "FINANCE", teamId: (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Financeiro" } })).id },
      { editionId: edition.id, volunteerId: purchasing.volunteerId, role: "PURCHASING", teamId: (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Compras" } })).id },
    ] });
    const leadSix = await login(roomSix.username);
    const leadEight = await login(roomEight.username);
    const kitchenSession = await login(kitchen.username);
    const financeSession = await login(finance.username);
    const purchasingSession = await login(purchasing.username);

    async function enroll(cookie: string, fullName: string, birthDate: string, guardianName = "Maria Souza Silva") {
      return post(`editions/${edition.id}/children`, { fullName, birthDate, guardian: { fullName: guardianName, relationship: "mãe", phone: "11987654321" } }, cookie);
    }
    expect((await enroll(coord, "Criança Nova Demais", "2023-01-17")).json().message).toMatch(/menos de 4/);
    expect((await enroll(coord, "Adolescente Colaborador", "2011-01-16")).json().message).toMatch(/colaborador/);
    const turnedTwelve = await enroll(coord, "Pedro Henrique Lima", "2014-12-01");
    expect(turnedTwelve.statusCode).toBe(201);
    expect((await db.enrollment.findFirstOrThrow({ where: { childId: turnedTwelve.json().childId }, include: { classroom: true } })).classroom?.id).toBe(twelve.id);
    expect((await enroll(coord, "Joana Estagio Martins", "2013-01-16")).statusCode).toBe(201);
    expect((await db.enrollment.findFirst({ where: { editionId: edition.id, child: { fullName: "Joana Estagio Martins" } }, include: { classroom: true } }))?.classroom?.id).toBe(stage.id);

    const ana = `Ana Clara ${suffix}`;
    const guardian = `Helena ${suffix}`;
    const preview = await post(`editions/${edition.id}/children/preview`, { fullName: ana, birthDate: "2017-01-16", guardianNames: [guardian] }, coord);
    expect(preview.json().matches).toEqual([]);
    expect((await enroll(coord, ana, "2017-01-16", guardian)).statusCode).toBe(201);
    const warned = await post(`editions/${edition.id}/children/preview`, { fullName: ana, birthDate: "2017-01-16", guardianNames: [guardian] }, coord);
    expect(warned.json().matches.length).toBeGreaterThan(0);
    expect((await enroll(coord, "Ana Clara Souza", "2017-01-16")).statusCode).toBe(201);

    await db.classroom.update({ where: { id: eight.id }, data: { capacity: 1 } });
    const first = await enroll(coord, "Bruno Alves Costa", "2019-01-16");
    const second = await enroll(coord, "Caio Alves Costa", "2019-01-16");
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    const firstEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: first.json().childId } });
    const secondEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: second.json().childId } });
    expect((await post(`editions/${edition.id}/enrollments/${secondEnrollment.id}/offer`, {}, coord)).statusCode).toBe(409);
    const raced = await Promise.all([
      post(`editions/${edition.id}/enrollments/${firstEnrollment.id}/offer`, {}, coord),
      post(`editions/${edition.id}/enrollments/${firstEnrollment.id}/offer`, {}, coord),
    ]);
    expect(raced.every((response) => response.statusCode === 204)).toBe(true);
    expect(await db.enrollment.count({ where: { classroomId: eight.id, status: { in: ["RESERVED", "CONFIRMED"] } } })).toBe(1);
    expect((await post(`editions/${edition.id}/enrollments/${firstEnrollment.id}/accept`, {}, coord)).statusCode).toBe(204);
    expect(await db.enrollment.count({ where: { classroomId: eight.id, status: "CONFIRMED" } })).toBe(1);
    expect((await post(`editions/${edition.id}/enrollments/${secondEnrollment.id}/offer`, {}, coord)).statusCode).toBe(409);

    const other = await enroll(coord, "Laura Mendes Rocha", "2021-01-16");
    expect((await get(`editions/${edition.id}/children/${other.json().childId}`, leadEight)).statusCode).toBe(404);
    expect((await get(`editions/${edition.id}/children`, kitchenSession)).statusCode).toBe(403);
    expect((await enroll(leadSix, "Coordenador Nao Inscreve", "2021-01-16")).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/children/registry`, leadSix)).statusCode).toBe(403);

    const present = await enroll(coord, "Lia Ferreira Gomes", "2021-01-16");
    const absent = await enroll(coord, "Diego Ferreira Gomes", "2021-01-16");
    const unmarked = await enroll(coord, "Eva Ferreira Gomes", "2021-01-16");
    for (const created of [other, present, absent, unmarked]) {
      const enrollment = await db.enrollment.findFirstOrThrow({ where: { childId: created.json().childId } });
      expect((await post(`editions/${edition.id}/enrollments/${enrollment.id}/confirm`, {}, coord)).statusCode).toBe(204);
    }
    const otherEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: other.json().childId } });
    const presentEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: present.json().childId } });
    const absentEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: absent.json().childId } });
    const lactoseLabel = `Lactose ${suffix}`;
    await db.restrictionTerm.create({ data: { label: lactoseLabel, scope: "DIETARY", createdById: coordination.id } });
    const lactose = await db.restrictionTerm.findFirstOrThrow({ where: { label: lactoseLabel } });
    await db.childRestriction.createMany({ data: [
      { childId: present.json().childId, termId: lactose.id, scope: "DIETARY" },
      { childId: present.json().childId, scope: "FOOD_ALLERGY", originalText: "Amendoim" },
      { childId: absent.json().childId, termId: lactose.id, scope: "DIETARY" },
    ] });
    await db.medication.create({ data: { childId: present.json().childId, name: "DIPIRONA-TESTE", dose: "1 ml", period: "5 dias", schedule: "12h", instructions: "Conforme o responsável" } });
    const day = "2027-01-16";
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: day, marks: [
      { enrollmentId: otherEnrollment.id, status: "PRESENT" },
      { enrollmentId: presentEnrollment.id, status: "PRESENT" }, { enrollmentId: absentEnrollment.id, status: "ABSENT" },
    ] }, leadSix)).statusCode).toBe(204);
    expect((await post(`editions/${edition.id}/calls/${six.id}/close`, { date: day }, leadSix)).json().message).toMatch(/sem marcação/);
    const kitchenResponse = await get(`editions/${edition.id}/kitchen?date=${day}`, kitchenSession);
    const kitchenBody = kitchenResponse.json();
    expect(JSON.stringify(kitchenBody)).not.toContain("DIPIRONA-TESTE");
    expect(JSON.stringify(kitchenBody)).not.toContain("11987654321");
    expect(keysOf(kitchenBody).has("medications")).toBe(false);
    expect(keysOf(kitchenBody).has("guardians")).toBe(false);
    expect(kitchenBody.classrooms.flatMap((classroom: { cards: Array<{ name: string }> }) => classroom.cards.map((card) => card.name))).toEqual(["Lia Ferreira Gomes"]);
    expect(kitchenBody.restrictionSummary).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: lactoseLabel, children: 1 }), expect.objectContaining({ label: "Amendoim", children: 1 }),
    ]));
    expect(kitchenBody.distinctChildrenWithRestrictions).toBe(1);
    expect(kitchenBody.headcount.consolidated).toBeNull();
    const unmarkedEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: unmarked.json().childId } });
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: day, marks: [{ enrollmentId: unmarkedEnrollment.id, status: "PRESENT" }] }, leadSix)).statusCode).toBe(204);
    expect((await post(`editions/${edition.id}/calls/${six.id}/close`, { date: day }, leadSix)).statusCode).toBe(204);
    expect((await post(`editions/${edition.id}/calls/${six.id}/reopen`, { date: day, justification: "curta" }, leadSix)).statusCode).toBe(400);
    expect((await post(`editions/${edition.id}/calls/${six.id}/reopen`, { date: day, justification: "Correção autorizada da chamada." }, leadEight)).statusCode).toBe(403);
    expect((await post(`editions/${edition.id}/calls/${six.id}/reopen`, { date: day, justification: "Correção autorizada da chamada." }, leadSix)).statusCode).toBe(204);

    const monitor = await db.volunteer.create({ data: { fullName: "Monitor da Cozinha" } });
    const kitchenTeam = await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } });
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: monitor.id, role: "MONITOR", teamId: kitchenTeam.id } });
    expect((await put(`editions/${edition.id}/staff`, { date: day, marks: [{ volunteerId: monitor.id, status: "PRESENT" }, { volunteerId: monitor.id, status: "PRESENT" }] }, kitchenSession)).statusCode).toBe(204);
    expect(await db.staffAttendance.count({ where: { editionId: edition.id, volunteerId: monitor.id, status: "PRESENT" } })).toBe(1);

    for (const cookie of [leadSix, leadEight, kitchenSession, purchasingSession, financeSession]) {
      expect((await post(`editions/${edition.id}/activities`, { title: "Atividade de outro perfil", date: day, startTime: "09:00", endTime: "10:00" }, cookie)).statusCode).toBe(403);
    }
    const local = await db.activity.create({ data: {
      editionId: edition.id, title: "Roda da sala", date: new Date(`${day}T00:00:00.000Z`), startTime: "09:00", endTime: "10:00",
      origin: "LOCAL", wholeEdition: false, createdById: roomSix.id, classrooms: { create: [{ classroomId: six.id, editionId: edition.id }] },
    } });
    expect((await post(`editions/${edition.id}/activities`, { title: "Gincana geral", date: day, startTime: "09:00", endTime: "10:00", classroomIds: [six.id] }, coord)).statusCode).toBe(201);
    expect((await db.activity.findUniqueOrThrow({ where: { id: local.id } })).startTime).toBe("09:00");
    expect(await db.notification.count({ where: { userId: roomSix.id, kind: "schedule.conflict" } })).toBe(1);
    const created = await post(`editions/${edition.id}/activities`, { title: "Chegada", date: day, startTime: "08:00", wholeEdition: true, notes: "Recepção na entrada" }, coord);
    expect(created.statusCode).toBe(201);
    expect((await post(`editions/${edition.id}/activities`, { title: "Horário inválido", date: day, startTime: "11:00", endTime: "10:00", wholeEdition: true }, coord)).statusCode).toBe(400);
    expect((await post(`editions/${edition.id}/activities`, { title: "Fora da edição", date: "2026-12-01", startTime: "08:00", wholeEdition: true }, coord)).statusCode).toBe(400);
    const kitchenList = await get(`editions/${edition.id}/activities?date=${day}`, kitchenSession);
    expect(kitchenList.json().activities.map((item: { title: string }) => item.title)).toEqual(["Chegada", "Gincana geral"]);
    expect(kitchenList.json().activities[0]).toMatchObject({ startTime: "08:00", endTime: null, notes: "Recepção na entrada" });
    expect((await get(`editions/${edition.id}/activities?date=${day}`, leadSix)).json().activities.map((item: { title: string }) => item.title)).toEqual(["Chegada", "Gincana geral", "Roda da sala"]);
    const patch = (path: string, payload: object, cookie: string) => app.inject({ method: "PATCH", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
    const remove = (path: string, cookie: string) => app.inject({ method: "DELETE", url: `/api/v1/${path}`, headers: { origin, cookie } });
    expect((await patch(`editions/${edition.id}/activities/${created.json().id}`, { title: "Chegada alterada", date: day, startTime: "08:15", notes: "Nova recepção" }, leadSix)).statusCode).toBe(403);
    expect((await patch(`editions/${edition.id}/activities/${created.json().id}`, { title: "Chegada alterada", date: day, startTime: "08:15", notes: "Nova recepção" }, coord)).statusCode).toBe(204);
    expect((await get(`editions/${edition.id}/activities?date=${day}`, financeSession)).json().activities[0]).toMatchObject({ title: "Chegada alterada", startTime: "08:15", notes: "Nova recepção" });
    const elsewhere = await db.edition.create({ data: { name: `Outra ${suffix}`, year: 2026, status: "ACTIVE", startDate: new Date("2026-01-10"), endDate: new Date("2026-01-20"), ageReferenceDate: new Date("2026-01-10") } });
    await db.editionAssignment.create({ data: { editionId: elsewhere.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    expect((await patch(`editions/${elsewhere.id}/activities/${created.json().id}`, { title: "Não vaza", date: "2026-01-10", startTime: "08:00" }, coord)).statusCode).toBe(404);
    expect((await get(`editions/${elsewhere.id}/activities?date=2026-01-10`, coord)).json().activities).toEqual([]);
    expect((await remove(`editions/${elsewhere.id}/activities/${created.json().id}`, coord)).statusCode).toBe(404);
    expect((await remove(`editions/${edition.id}/activities/${created.json().id}`, kitchenSession)).statusCode).toBe(403);
    expect((await remove(`editions/${edition.id}/activities/${created.json().id}`, coord)).statusCode).toBe(204);
    expect((await get(`editions/${edition.id}/activities?date=${day}`, leadSix)).json().activities.map((item: { title: string }) => item.title)).not.toContain("Chegada alterada");

    const task = await post(`editions/${edition.id}/tasks`, { title: "Levar fruta", details: "A sala pede fruta cortada.", targetTeamId: kitchenTeam.id }, leadSix);
    expect(task.statusCode).toBe(201);
    expect(task.json().status).toBe("PENDING_APPROVAL");
    expect((await post(`editions/${edition.id}/tasks/${task.json().id}/complete`, {}, kitchenSession)).statusCode).toBe(409);
    expect((await post(`editions/${edition.id}/tasks/${task.json().id}/approve`, {}, coord)).statusCode).toBe(204);
    expect((await post(`editions/${edition.id}/tasks/${task.json().id}/complete`, {}, kitchenSession)).statusCode).toBe(204);
    expect((await post(`editions/${edition.id}/tasks/${task.json().id}/reopen`, {}, leadSix)).statusCode).toBe(403);
    expect((await post(`editions/${edition.id}/tasks/${task.json().id}/reopen`, {}, kitchenSession)).statusCode).toBe(204);

    expect((await post(`editions/${edition.id}/occurrences`, { enrollmentId: presentEnrollment.id, type: "HEALTH", level: "RED", alertCoordination: false, description: "Queixa leve sem pedido de aviso." }, leadSix)).statusCode).toBe(201);
    expect(await db.notification.count({ where: { kind: "occurrence.alert", editionId: edition.id } })).toBe(0);
    expect((await post(`editions/${edition.id}/occurrences`, { enrollmentId: presentEnrollment.id, type: "BEHAVIOR", level: "GREEN", alertCoordination: true, description: "A coordenação precisa acompanhar este caso." }, leadSix)).statusCode).toBe(201);
    expect(await db.notification.count({ where: { kind: "occurrence.alert", userId: coordination.id } })).toBe(1);
    expect(await db.notification.count({ where: { kind: "occurrence.alert", userId: kitchen.id } })).toBe(0);
    expect((await get(`editions/${edition.id}/occurrences`, kitchenSession)).statusCode).toBe(403);

    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const idempotency = `compra-${suffix}`;
    const purchase = await app.inject({ method: "POST", url: `/api/v1/editions/${edition.id}/purchases`, headers: { origin, cookie: purchasingSession, "content-type": "application/json", "idempotency-key": idempotency }, payload: { description: "Compra de frutas", amount: "40.00", occurredOn: today } });
    const repeat = await app.inject({ method: "POST", url: `/api/v1/editions/${edition.id}/purchases`, headers: { origin, cookie: purchasingSession, "content-type": "application/json", "idempotency-key": idempotency }, payload: { description: "Compra de frutas", amount: "40.00", occurredOn: today } });
    expect(purchase.statusCode).toBe(201);
    expect(repeat.json().id).toBe(purchase.json().id);
    expect(await db.ledgerEntry.count({ where: { editionId: edition.id, category: "compra" } })).toBe(1);
    expect((await post(`editions/${edition.id}/ledger/${purchase.json().ledgerEntryId}/reverse`, {}, purchasingSession)).statusCode).toBe(403);
    expect((await post(`editions/${edition.id}/ledger/${purchase.json().ledgerEntryId}/reverse`, {}, financeSession)).statusCode).toBe(201);
    expect(await db.ledgerEntry.count({ where: { editionId: edition.id } })).toBe(2);
    expect((await get(`editions/${edition.id}/ledger`, financeSession)).json().balance).toBe("0.00");
    expect((await post(`editions/${edition.id}/ledger/${purchase.json().ledgerEntryId}/reverse`, {}, financeSession)).statusCode).toBe(409);

    expect((await post(`editions/${edition.id}/close`, { justification: "Encerramento de teste com pendências conhecidas." }, coord)).statusCode).toBe(200);
    expect((await post(`editions/${edition.id}/activities`, { title: "Depois do fim", date: day, startTime: "08:00", wholeEdition: true }, coord)).statusCode).toBe(409);
    expect((await enroll(coord, "Depois do Fim", "2021-01-16")).statusCode).toBe(409);
    expect((await get(`editions/${edition.id}/children`, coord)).statusCode).toBe(200);
    expect((await post(`editions/${edition.id}/close`, { justification: "Tentar reabrir não é permitido aqui." }, coord)).statusCode).toBe(409);
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
