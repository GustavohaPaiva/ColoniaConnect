import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { createApp } from "./app.js";
import { montarEstruturaDeTeste } from "./estrutura-teste.js";
import { concederAcessoDePapel, gravarConcessoesDoPapel } from "./concessoes.js";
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
  const app = await createApp(db, origin, { authMax: 200, now: () => new Date("2027-01-16T15:00:00.000Z") });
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
    await montarEstruturaDeTeste(db, edition.id);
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
      { editionId: edition.id, volunteerId: finance.volunteerId, role: "FINANCE" },
      { editionId: edition.id, volunteerId: purchasing.volunteerId, role: "PURCHASING", teamId: (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Compras" } })).id },
    ] });
    const cozinhaId = (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Cozinha" } })).id;
    const comprasId = (await db.team.findFirstOrThrow({ where: { editionId: edition.id, name: "Compras" } })).id;
    await concederAcessoDePapel(db, edition.id, coordination.volunteerId, "COORDINATION");
    await concederAcessoDePapel(db, edition.id, roomSix.volunteerId, "CLASS_COORDINATOR", { classroomId: six.id });
    await concederAcessoDePapel(db, edition.id, roomEight.volunteerId, "CLASS_COORDINATOR", { classroomId: eight.id });
    await concederAcessoDePapel(db, edition.id, kitchen.volunteerId, "KITCHEN", { teamId: cozinhaId });
    await concederAcessoDePapel(db, edition.id, finance.volunteerId, "FINANCE");
    await concederAcessoDePapel(db, edition.id, purchasing.volunteerId, "PURCHASING", { teamId: comprasId });
    await gravarConcessoesDoPapel(db, edition.id, roomSix.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, roomEight.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, kitchen.volunteerId, "KITCHEN");
    await gravarConcessoesDoPapel(db, edition.id, finance.volunteerId, "FINANCE");
    await gravarConcessoesDoPapel(db, edition.id, purchasing.volunteerId, "PURCHASING");
    const leadSix = await login(roomSix.username);
    const leadEight = await login(roomEight.username);
    const kitchenSession = await login(kitchen.username);
    const financeSession = await login(finance.username);
    const purchasingSession = await login(purchasing.username);

    async function enroll(cookie: string, fullName: string, birthDate: string, guardianName = "Maria Souza Silva") {
      return post(`editions/${edition.id}/children`, { fullName, birthDate, guardian: { fullName: guardianName, relationship: "mãe", phone: "11987654321" } }, cookie);
    }
    expect((await enroll(coord, "Criança Nova Demais", "2023-01-17")).json().message).toMatch(/Não há turma para 3 anos/);
    expect((await enroll(coord, "Adolescente Colaborador", "2011-01-16")).json().message).toMatch(/Não há turma para 16 anos/);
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
    await db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date(`${day}T00:00:00.000Z`) } });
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
    await gravarConcessoesDoPapel(db, edition.id, monitor.id, "MONITOR");
    expect((await put(`editions/${edition.id}/staff`, { date: day, marks: [{ volunteerId: monitor.id, status: "PRESENT" }, { volunteerId: monitor.id, status: "PRESENT" }] }, kitchenSession)).statusCode).toBe(204);
    expect(await db.staffAttendance.count({ where: { editionId: edition.id, volunteerId: monitor.id, status: "PRESENT" } })).toBe(1);

    const foraDoDia = "2027-01-17";
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: foraDoDia, marks: [{ enrollmentId: presentEnrollment.id, status: "ABSENT" }] }, leadSix)).statusCode).toBe(400);
    expect((await put(`editions/${edition.id}/staff`, { date: foraDoDia, marks: [{ volunteerId: monitor.id, status: "ABSENT" }] }, kitchenSession)).statusCode).toBe(400);
    expect((await put(`editions/${edition.id}/visitors`, { date: foraDoDia, count: 2 }, coord)).statusCode).toBe(400);
    expect((await get(`editions/${edition.id}/calls?date=${foraDoDia}`, coord)).statusCode).toBe(200);
    expect((await db.attendance.findUnique({ where: { enrollmentId_date: { enrollmentId: presentEnrollment.id, date: new Date(`${day}T00:00:00.000Z`) } } }))?.status).toBe("PRESENT");

    const eventos = (await get(`editions/${edition.id}/calls?date=${day}`, leadSix)).json().calls[0].events.map((evento: { action: string }) => evento.action);
    expect(eventos).toEqual(expect.arrayContaining(["closed", "reopened"]));
    const chamadasOito = await get(`editions/${edition.id}/calls?date=${day}`, leadEight);
    expect(chamadasOito.json().calls.map((item: { id: string }) => item.id)).toEqual([eight.id]);
    expect(JSON.stringify(chamadasOito.json())).not.toContain("Lia Ferreira Gomes");
    expect((await put(`editions/${edition.id}/calls/${eight.id}`, { date: day, marks: [{ enrollmentId: firstEnrollment.id, status: "ABSENT" }] }, leadSix)).statusCode).toBe(403);
    expect(await db.attendance.count({ where: { enrollmentId: firstEnrollment.id } })).toBe(0);
    expect((await get(`editions/${edition.id}/calls?date=${day}`, kitchenSession)).statusCode).toBe(403);

    const equipeCozinha = await get(`editions/${edition.id}/staff?date=${day}`, kitchenSession);
    expect(equipeCozinha.json().people.map((pessoa: { name: string }) => pessoa.name)).toContain("Monitor da Cozinha");
    expect(equipeCozinha.json().people.every((pessoa: { team: string | null }) => pessoa.team === "Cozinha")).toBe(true);
    expect(equipeCozinha.json().people.some((pessoa: { name: string }) => pessoa.name === "Coordenador Seis")).toBe(false);
    const equipeSala = await get(`editions/${edition.id}/staff?date=${day}`, leadSix);
    expect(equipeSala.json().people.some((pessoa: { name: string }) => pessoa.name === "Coordenador Seis")).toBe(true);
    expect(equipeSala.json().people.some((pessoa: { volunteerId: string }) => pessoa.volunteerId === monitor.id)).toBe(false);
    const equipeFinanceiro = await get(`editions/${edition.id}/staff?date=${day}`, financeSession);
    expect(equipeFinanceiro.statusCode).toBe(200);
    expect(equipeFinanceiro.json().people).toEqual([]);
    const lancamento = await post(`editions/${edition.id}/ledger`, {
      direction: "IN", amount: "10.00", description: "Apoio da edição", occurredOn: day, category: "doacao",
    }, financeSession);
    expect(lancamento.statusCode).toBe(201);
    expect((await post(`editions/${edition.id}/ledger`, {
      direction: "IN", amount: "1.00", description: "Previsão", occurredOn: "2027-01-17", category: "doacao",
    }, financeSession)).statusCode).toBe(400);
    expect((await put(`editions/${edition.id}/staff`, { date: day, marks: [{ volunteerId: monitor.id, status: "ABSENT" }] }, leadSix)).statusCode).toBe(403);
    expect((await put(`editions/${edition.id}/staff`, { date: day, marks: [{ volunteerId: roomSix.volunteerId, status: "PRESENT" }] }, kitchenSession)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/staff?date=${day}`, coord)).json().people.some((pessoa: { volunteerId: string }) => pessoa.volunteerId === monitor.id)).toBe(true);

    const semSala = await user("sem-sala", "Coordenador Sem Sala");
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: semSala.volunteerId, role: "CLASS_COORDINATOR" } });
    await concederAcessoDePapel(db, edition.id, semSala.volunteerId, "CLASS_COORDINATOR");
    await gravarConcessoesDoPapel(db, edition.id, semSala.volunteerId, "CLASS_COORDINATOR");
    const sessaoSemSala = await login(semSala.username);
    const chamadaSolta = await get(`editions/${edition.id}/calls?date=${day}`, sessaoSemSala);
    expect(chamadaSolta.statusCode).toBe(200);
    expect(chamadaSolta.json().calls).toEqual([]);
    expect(JSON.stringify(chamadaSolta.json())).not.toContain("Lia Ferreira Gomes");
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: day, marks: [{ enrollmentId: presentEnrollment.id, status: "ABSENT" }] }, sessaoSemSala)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/staff?date=${day}`, sessaoSemSala)).json().people).toEqual([]);
    expect((await get(`editions/${edition.id}/reports/attendance?format=csv&date=${day}`, sessaoSemSala)).statusCode).toBe(403);
    const semEquipe = await user("sem-equipe", "Cozinha Sem Equipe");
    await db.editionAssignment.create({ data: { editionId: edition.id, volunteerId: semEquipe.volunteerId, role: "KITCHEN" } });
    await concederAcessoDePapel(db, edition.id, semEquipe.volunteerId, "KITCHEN");
    await gravarConcessoesDoPapel(db, edition.id, semEquipe.volunteerId, "KITCHEN");
    const sessaoSemEquipe = await login(semEquipe.username);
    expect((await get(`editions/${edition.id}/staff?date=${day}`, sessaoSemEquipe)).json().people).toEqual([]);
    expect((await put(`editions/${edition.id}/staff`, { date: day, marks: [{ volunteerId: monitor.id, status: "ABSENT" }] }, sessaoSemEquipe)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/calls?date=${day}`, sessaoSemEquipe)).statusCode).toBe(403);

    expect((await put(`editions/${edition.id}/visitors`, { date: day, count: 4 }, coord)).statusCode).toBe(204);
    expect((await put(`editions/${edition.id}/visitors`, { date: day, count: 1 }, leadSix)).statusCode).toBe(403);
    expect((await put(`editions/${edition.id}/visitors`, { date: day, count: 1 }, kitchenSession)).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/calls?date=${day}`, coord)).json().visitors).toBe(4);
    expect((await get(`editions/${edition.id}/calls?date=${day}`, leadSix)).json().visitors).toBeNull();

    await db.editionOperatingDay.delete({ where: { editionId_date: { editionId: edition.id, date: new Date(`${day}T00:00:00.000Z`) } } });
    const historico = await get(`editions/${edition.id}/calls?date=${day}`, coord);
    expect(historico.statusCode).toBe(200);
    expect(historico.json().calls.find((item: { id: string }) => item.id === six.id).children).toEqual(expect.arrayContaining([expect.objectContaining({ name: "Lia Ferreira Gomes", status: "PRESENT" })]));
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: day, marks: [{ enrollmentId: presentEnrollment.id, status: "ABSENT" }] }, leadSix)).statusCode).toBe(400);
    expect((await post(`editions/${edition.id}/calls/${six.id}/close`, { date: day }, leadSix)).statusCode).toBe(400);
    expect(await db.attendance.count({ where: { enrollmentId: presentEnrollment.id, status: "PRESENT" } })).toBe(1);
    expect(await db.visitorDay.findUnique({ where: { editionId_date: { editionId: edition.id, date: new Date(`${day}T00:00:00.000Z`) } } })).toMatchObject({ count: 4 });
    await db.editionOperatingDay.create({ data: { editionId: edition.id, date: new Date(`${day}T00:00:00.000Z`) } });

    expect((await post(`editions/${edition.id}/calls/${six.id}/close`, { date: day }, leadSix)).statusCode).toBe(204);
    const cozinhaAntes = await get(`editions/${edition.id}/kitchen?date=${day}`, kitchenSession);
    const novoNome = `Novo Depois ${suffix}`;
    const novo = await enroll(coord, novoNome, "2021-01-16");
    const novoEnrollment = await db.enrollment.findFirstOrThrow({ where: { childId: novo.json().childId } });
    expect((await post(`editions/${edition.id}/enrollments/${novoEnrollment.id}/confirm`, {}, coord)).statusCode).toBe(204);
    const cozinhaDepois = await get(`editions/${edition.id}/kitchen?date=${day}`, kitchenSession);
    expect(cozinhaDepois.json().headcount.childrenPresent).toBe(cozinhaAntes.json().headcount.childrenPresent);
    expect(JSON.stringify(cozinhaDepois.json())).not.toContain(novoNome);
    expect(cozinhaDepois.json().headcount.childrenPartial).toBe(true);
    const salaSeis = await get(`editions/${edition.id}/calls?date=${day}`, leadSix);
    expect(salaSeis.json().calls).toHaveLength(1);
    expect(salaSeis.json().calls[0]).toMatchObject({ closed: true, complete: false, concluded: false, inconsistent: true });
    expect(salaSeis.json().calls[0].unmarked).toBeGreaterThan(0);
    expect((await put(`editions/${edition.id}/calls/${six.id}`, { date: day, marks: [{ enrollmentId: novoEnrollment.id, status: "PRESENT" }] }, leadSix)).statusCode).toBe(409);
    expect((await db.attendance.findUnique({ where: { enrollmentId_date: { enrollmentId: presentEnrollment.id, date: new Date(`${day}T00:00:00.000Z`) } } }))?.status).toBe("PRESENT");
    expect(await db.attendance.count({ where: { enrollmentId: novoEnrollment.id } })).toBe(0);

    const fichaLia = await get(`editions/${edition.id}/children/${present.json().childId}`, coord);
    const fichaDiego = await get(`editions/${edition.id}/children/${absent.json().childId}`, coord);
    expect(fichaLia.json().history.find((item: { edition: { id: string } }) => item.edition.id === edition.id).attendance).toBe(1);
    expect(fichaDiego.json().history.find((item: { edition: { id: string } }) => item.edition.id === edition.id).attendance).toBe(0);
    const relatorioSala = await get(`editions/${edition.id}/reports/attendance?format=csv&date=${day}`, leadSix);
    expect(relatorioSala.statusCode).toBe(200);
    expect(relatorioSala.body).toContain("Lia Ferreira Gomes");
    expect(relatorioSala.body).toContain("Presente");
    expect(relatorioSala.body).toContain(novoNome);
    expect(relatorioSala.body).toContain("Não marcado");
    expect(relatorioSala.body).not.toContain("Bruno Alves Costa");
    const relatorioOito = await get(`editions/${edition.id}/reports/attendance?format=csv&date=${day}`, leadEight);
    expect(relatorioOito.body).not.toContain("Lia Ferreira Gomes");
    expect(relatorioOito.body).toContain("Bruno Alves Costa");
    expect((await get(`editions/${edition.id}/reports/attendance?format=csv&date=${day}&classroomId=${eight.id}`, leadSix)).statusCode).toBe(403);
    const relatorioPdf = await get(`editions/${edition.id}/reports/attendance?format=pdf&date=${day}`, coord);
    expect(relatorioPdf.statusCode).toBe(200);
    expect(String(relatorioPdf.headers["content-type"])).toContain("pdf");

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
    const created = await post(`editions/${edition.id}/activities`, { title: "Chegada", date: day, startTime: "08:00", endTime: "08:40", wholeEdition: true, notes: "Recepção na entrada" }, coord);
    expect(created.statusCode).toBe(201);
    const semTermino = await post(`editions/${edition.id}/activities`, { title: "Sem término", date: day, startTime: "08:00", wholeEdition: true }, coord);
    expect(semTermino.statusCode).toBe(400);
    expect(semTermino.json().message).toMatch(/término/i);
    expect((await post(`editions/${edition.id}/activities`, { title: "Término igual", date: day, startTime: "08:00", endTime: "08:00", wholeEdition: true }, coord)).statusCode).toBe(400);
    expect((await post(`editions/${edition.id}/activities`, { title: "Horário inválido", date: day, startTime: "11:00", endTime: "10:00", wholeEdition: true }, coord)).statusCode).toBe(400);
    expect((await post(`editions/${edition.id}/activities`, { title: "Fora da edição", date: "2026-12-01", startTime: "08:00", endTime: "09:00", wholeEdition: true }, coord)).statusCode).toBe(400);
    const legado = await db.activity.create({ data: {
      editionId: edition.id, title: "Registro antigo", date: new Date(`${day}T00:00:00.000Z`), startTime: "07:30", endTime: null,
      origin: "GENERAL", wholeEdition: true, createdById: coordination.id,
    } });
    const legadoLista = await get(`editions/${edition.id}/activities?date=${day}`, coord);
    expect(legadoLista.json().activities.find((item: { title: string }) => item.title === "Registro antigo")).toMatchObject({ startTime: "07:30", endTime: null });
    await db.activity.delete({ where: { id: legado.id } });
    const kitchenList = await get(`editions/${edition.id}/activities?date=${day}`, kitchenSession);
    expect(kitchenList.json().activities.map((item: { title: string }) => item.title)).toEqual(["Chegada", "Gincana geral"]);
    expect(kitchenList.json().activities[0]).toMatchObject({ startTime: "08:00", endTime: "08:40", notes: "Recepção na entrada" });
    expect((await get(`editions/${edition.id}/activities?date=${day}`, leadSix)).json().activities.map((item: { title: string }) => item.title)).toEqual(["Chegada", "Gincana geral", "Roda da sala"]);
    const patch = (path: string, payload: object, cookie: string) => app.inject({ method: "PATCH", url: `/api/v1/${path}`, headers: { origin, cookie, "content-type": "application/json" }, payload });
    const remove = (path: string, cookie: string) => app.inject({ method: "DELETE", url: `/api/v1/${path}`, headers: { origin, cookie } });
    expect((await patch(`editions/${edition.id}/activities/${created.json().id}`, { title: "Chegada alterada", date: day, startTime: "08:15", endTime: "09:00", notes: "Nova recepção" }, leadSix)).statusCode).toBe(403);
    expect((await patch(`editions/${edition.id}/activities/${created.json().id}`, { title: "Chegada alterada", date: day, startTime: "08:15", notes: "Nova recepção" }, coord)).statusCode).toBe(400);
    expect((await patch(`editions/${edition.id}/activities/${created.json().id}`, { title: "Chegada alterada", date: day, startTime: "08:15", endTime: "09:00", notes: "Nova recepção" }, coord)).statusCode).toBe(204);
    expect((await get(`editions/${edition.id}/activities?date=${day}`, financeSession)).json().activities[0]).toMatchObject({ title: "Chegada alterada", startTime: "08:15", endTime: "09:00", notes: "Nova recepção" });
    const elsewhere = await db.edition.create({ data: { name: `Outra ${suffix}`, year: 2026, status: "ACTIVE", startDate: new Date("2026-01-10"), endDate: new Date("2026-01-20"), ageReferenceDate: new Date("2026-01-10") } });
    await db.editionAssignment.create({ data: { editionId: elsewhere.id, volunteerId: coordination.volunteerId, role: "COORDINATION" } });
    await concederAcessoDePapel(db, elsewhere.id, coordination.volunteerId, "COORDINATION");
    expect((await patch(`editions/${elsewhere.id}/activities/${created.json().id}`, { title: "Não vaza", date: "2026-01-10", startTime: "08:00", endTime: "09:00" }, coord)).statusCode).toBe(404);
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
    expect(await db.ledgerEntry.count({ where: { editionId: edition.id } })).toBe(3);
    expect((await get(`editions/${edition.id}/ledger`, financeSession)).json().balance).toBe("10.00");
    expect((await post(`editions/${edition.id}/ledger/${purchase.json().ledgerEntryId}/reverse`, {}, financeSession)).statusCode).toBe(409);

    expect((await post(`editions/${edition.id}/close`, { confirmation: "encerrar" }, coord)).statusCode).toBe(400);
    expect((await db.edition.findUniqueOrThrow({ where: { id: edition.id } })).status).toBe("ACTIVE");
    expect((await post(`editions/${edition.id}/close`, { confirmation: "ENCERRAR" }, coord)).statusCode).toBe(200);
    expect((await post(`editions/${edition.id}/activities`, { title: "Depois do fim", date: day, startTime: "08:00", endTime: "09:00", wholeEdition: true }, coord)).statusCode).toBe(403);
    expect((await enroll(coord, "Depois do Fim", "2021-01-16")).statusCode).toBe(403);
    expect((await get(`editions/${edition.id}/children`, coord)).statusCode).toBe(403);
    expect((await post(`editions/${edition.id}/close`, { confirmation: "ENCERRAR" }, coord)).statusCode).toBe(403);
  } finally {
    await app.close();
    await db.$disconnect();
  }
}, 60_000);
