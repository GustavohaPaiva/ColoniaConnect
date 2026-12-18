import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
import { connectDatabase } from "./db.js";
import { hashPassword, newToken } from "./security.js";

const origin = "http://localhost:5173";
const integration = process.env.TEST_DATABASE_URL ? test : test.skip;

integration("session recovery, edition isolation, and concurrent confirmation of the last spot", async () => {
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const app = await createApp(db, origin);
  const date = new Date("2027-01-01");
  const suffix = randomUUID();
  const password = newToken();
  const nextPassword = newToken();

  try {
    const [edition, otherEdition] = await Promise.all(["A", "B"].map((name) => db.edition.create({
      data: { name: `${name} ${suffix}`, year: 2027, startDate: date, endDate: date, ageReferenceDate: date, status: "ACTIVE" },
    })));
    const [classroom, otherClassroom, sameEditionClassroom] = await Promise.all([
      db.classroom.create({ data: { editionId: edition.id, name: "Sala A", ageGroup: "8–10", capacity: 1 } }),
      db.classroom.create({ data: { editionId: otherEdition.id, name: "Sala B", ageGroup: "8–10" } }),
      db.classroom.create({ data: { editionId: edition.id, name: "Sala C", ageGroup: "8–10" } }),
    ]);
    const [first, second] = await Promise.all(["A", "B"].map((fullName) => db.enrollment.create({
      data: { edition: { connect: { id: edition.id } }, child: { create: { fullName, birthDate: date } } },
    })));
    await expect(db.enrollment.update({
      where: { id: first.id }, data: { classroomId: otherClassroom.id },
    })).rejects.toMatchObject({ code: "P2003" });

    const passwordHash = await hashPassword(password);
    const [coordinator, classroomLead] = await Promise.all([
      db.user.create({ data: { username: `coord-${suffix}`, passwordHash, mustChangePassword: true,
        volunteer: { create: { fullName: "Coordenação" } } } }),
      db.user.create({ data: { username: `turma-${suffix}`, passwordHash,
        volunteer: { create: { fullName: "Coordenador da turma" } } } }),
    ]);
    await db.editionAssignment.createMany({ data: [
      { editionId: edition.id, volunteerId: coordinator.volunteerId, role: "COORDINATION" },
      { editionId: edition.id, volunteerId: classroomLead.volunteerId, role: "CLASS_COORDINATOR", classroomId: classroom.id },
    ] });
    const watched = await db.child.create({ data: { fullName: "Lia da Sala", birthDate: new Date("2019-01-01T00:00:00.000Z") } });
    await db.enrollment.create({ data: { editionId: edition.id, childId: watched.id, classroomId: classroom.id, status: "WAITLISTED" } });
    const monitor = await db.volunteer.create({ data: { fullName: "Monitor da Sala" } });
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: monitor.id, role: "MONITOR", classroomId: classroom.id } });
    await concederAcessoDePapel(db, edition.id, coordinator.volunteerId, "COORDINATION");
    await concederAcessoDePapel(db, edition.id, classroomLead.volunteerId, "CLASS_COORDINATOR", { classroomId: classroom.id });
    await gravarConcessoesDoPapel(db, edition.id, classroomLead.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, monitor.id, "MONITOR");

    const post = (path: string, payload: object, cookie = "", requestOrigin = origin) => app.inject({
      method: "POST", url: `/api/v1/${path}`, headers: { origin: requestOrigin, cookie }, payload,
    });
    const get = (path: string, cookie: string) => app.inject({
      method: "GET", url: `/api/v1/${path}`, headers: { cookie },
    });
    async function login(username: string, currentPassword: string) {
      const response = await post("auth/login", { username, password: currentPassword });
      expect(response.statusCode).toBe(204);
      expect(response.headers["set-cookie"]).toMatch(/HttpOnly/);
      return String(response.headers["set-cookie"]).split(";")[0];
    }

    expect((await post("auth/login", { username: coordinator.username, password }, "", "https://example.invalid")).statusCode).toBe(403);
    const temporary = await login(coordinator.username, password);
    const classrooms = `editions/${edition.id}/classrooms`;
    expect((await get(classrooms, temporary)).statusCode).toBe(403);
    expect((await post("auth/password", { currentPassword: password, newPassword: nextPassword }, temporary)).statusCode).toBe(204);
    expect((await get("auth/me", temporary)).statusCode).toBe(401);
    const session = await login(coordinator.username, nextPassword);
    const classroomSession = await login(classroomLead.username, password);
    expect((await get(classrooms, classroomSession)).json()).toEqual([expect.objectContaining({ id: classroom.id })]);
    expect((await get(classrooms, session)).json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: classroom.id }), expect.objectContaining({ id: sameEditionClassroom.id }),
    ]));
    expect((await get(`editions/${otherEdition.id}/classrooms`, session)).statusCode).toBe(403);
    const detail = `editions/${edition.id}/classrooms/${classroom.id}`;
    const room = (await get(detail, session)).json();
    expect(room).toEqual(expect.objectContaining({ id: classroom.id, confirmed: 0, reserved: 0, waitlisted: 1, childrenTruncated: false }));
    expect(room.children).toEqual([expect.objectContaining({ fullName: "Lia da Sala", age: 8, status: "WAITLISTED" })]);
    expect(room.staff).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Monitor da Sala", role: "MONITOR" }),
      expect.objectContaining({ name: "Coordenador da turma", role: "COORDINATOR" }),
    ]));
    expect((await get(detail, classroomSession)).json().children).toEqual(room.children);
    expect((await get(`editions/${edition.id}/classrooms/${sameEditionClassroom.id}`, classroomSession)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/classrooms/${randomUUID()}`, classroomSession)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/classrooms/${randomUUID()}`, session)).statusCode).toBe(404);
    expect((await get(`editions/${otherEdition.id}/classrooms/${otherClassroom.id}`, session)).statusCode).toBe(403);
    const confirm = (id: string, cookie: string) =>
      post(`editions/${edition.id}/enrollments/${id}/confirm`, { classroomId: classroom.id }, cookie);
    expect((await confirm(first.id, classroomSession)).statusCode).toBe(403);
    const results = await Promise.all([confirm(first.id, session), confirm(second.id, session)]);
    expect(results.map((response) => response.statusCode).sort()).toEqual([204, 409]);
    expect(await db.auditLog.count({ where: { editionId: edition.id, action: "enrollment.confirmed" } })).toBe(1);
    await db.edition.update({ where: { id: edition.id }, data: { status: "CLOSED" } });
    expect((await get(classrooms, session)).statusCode).toBe(200);
    expect((await confirm(second.id, session)).statusCode).toBe(409);
    expect((await post("auth/logout", {}, session)).statusCode).toBe(204);
    expect((await get("auth/me", session)).statusCode).toBe(401);

    const outstanding = await login(coordinator.username, nextPassword);
    const reset = await post(`accounts/${coordinator.id}/reset`, {}, outstanding);
    expect(reset.statusCode).toBe(200);
    const temporaryPassword = reset.json().temporaryPassword as string;
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(15);
    expect(JSON.stringify(await db.auditLog.findMany({ where: { targetId: coordinator.id } }))).not.toContain(temporaryPassword);
    expect((await get("auth/me", outstanding)).statusCode).toBe(401);
    const recovered = await login(coordinator.username, temporaryPassword);
    expect((await get("auth/me", recovered)).json()).toMatchObject({ mustChangePassword: true, editions: [] });
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 30_000);
