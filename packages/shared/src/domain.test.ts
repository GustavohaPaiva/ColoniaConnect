import { expect, test } from "vitest";
import {
  CLASSROOM_BANDS, REFERENCE_EDITION_AGE_DATE, REFERENCE_EDITION_YEAR, addDays, ageFitsClassroom, ageOn, assignClassroomForAge, audiencesOverlap, birthRangeForAges, canCancelTask,
  classroomPlacementMessage, classroomsByLabel, defaultAgeReferenceDate, duplicateReasons, editionDayKind, isOperationalDate, isPreparatoryDate, isWeekendDate, matchClassroomForAge, operationalDayForModules, operationalEditionDays, preparatoryEditionDays, selectOperationalDay, selectOperationalEditionDay, sortedUniqueDates, todayInSaoPaulo, volunteerDuplicateReasons,
  executesTask, kitchenView, ledgerBalance, orderedWaitlist, scheduleDecision, taskStartsPending,
  type ActivityView,
} from "./domain.js";

const reference = "2027-01-16";

test("volunteer duplicates warn on name or phone and do not treat the phone as a unique key", () => {
  expect(volunteerDuplicateReasons(
    { fullName: "Ana  Clara Souza", phone: "11987654321" },
    { fullName: "ana clara souza", phone: "11987654321" },
  )).toEqual(["O nome completo e o telefone coincidem."]);
  expect(volunteerDuplicateReasons(
    { fullName: "Ana Clara Souza", phone: "11911111111" },
    { fullName: "Ana Clara Souza", phone: "11922222222" },
  )).toEqual(["O nome completo coincide."]);
  expect(volunteerDuplicateReasons(
    { fullName: "Bruno Alves Costa", phone: "11987654321" },
    { fullName: "Ana Clara Souza", phone: "11987654321" },
  )).toEqual(["O telefone coincide."]);
  expect(volunteerDuplicateReasons(
    { fullName: "Ana Clara Souza", phone: null },
    { fullName: "Bruno Alves Costa", phone: null },
  )).toEqual([]);
});

test("the 2027 edition calculates age on 9 January", () => {
  expect(REFERENCE_EDITION_YEAR).toBe(2027);
  expect(REFERENCE_EDITION_AGE_DATE).toBe("2027-01-09");
  expect(ageOn("2019-01-09", REFERENCE_EDITION_AGE_DATE)).toBe(8);
  expect(ageOn("2019-01-10", REFERENCE_EDITION_AGE_DATE)).toBe(7);
  expect(ageOn("2019-01-10", "2027-01-16")).toBe(8);
});

test("age uses the edition date instead of today", () => {
  expect(ageOn("2014-12-01", reference)).toBe(12);
  expect(ageOn("2014-12-01", "2026-11-12")).toBe(11);
  expect(ageOn("2013-01-16", reference)).toBe(14);
  expect(ageOn("2013-01-17", reference)).toBe(13);
  expect(ageOn("2011-01-17", reference)).toBe(15);
  expect(ageOn("2011-01-16", reference)).toBe(16);
  expect(ageOn("2023-01-16", reference)).toBe(4);
  expect(ageOn("2023-01-17", reference)).toBe(3);
  expect(CLASSROOM_BANDS.map((band) => band.ageGroup)).toEqual(["4-5", "6", "7", "8", "9", "10", "11", "12", "estagio"]);
  expect(CLASSROOM_BANDS.find((band) => band.ageGroup === "12")).toMatchObject({ minAge: 12, maxAge: 12, name: "12 anos" });
  expect(CLASSROOM_BANDS.find((band) => band.ageGroup === "estagio")).toMatchObject({ minAge: 13, maxAge: 15, name: "Estágio" });
  const modelo = CLASSROOM_BANDS.map((band) => ({ ...band, id: band.ageGroup }));
  for (const age of [5, 6, 11, 12, 13]) {
    const range = birthRangeForAges(reference, age, age);
    expect(ageOn(range.from, reference)).toBe(age);
    expect(ageOn(range.to, reference)).toBe(age);
    expect(ageOn(addDays(range.from, -1), reference)).toBe(age + 1);
    expect(ageOn(addDays(range.to, 1), reference)).toBe(age - 1);
    expect(matchClassroomForAge(modelo, ageOn(range.from, reference))).toEqual(matchClassroomForAge(modelo, age));
  }
  const leap = birthRangeForAges("2024-02-29", 1, 1);
  expect(ageOn(leap.from, "2024-02-29")).toBe(1);
  expect(ageOn(leap.to, "2024-02-29")).toBe(1);
});

test("cada edição distribui pela própria faixa, inclusive nos limites, e não escolhe entre turmas sobrepostas", () => {
  const cinco = { id: "cinco", name: "5 anos", minAge: 5, maxAge: 5 };
  const seisSete = { id: "seis-sete", name: "6 e 7 anos", minAge: 6, maxAge: 7 };
  const estagio = { id: "estagio", name: "Estágio", minAge: 13, maxAge: 15 };
  const edicaoNova = [cinco, seisSete, estagio];
  const edicaoAntiga = [{ id: "quatro", name: "4 e 5 anos", minAge: 4, maxAge: 5 }];
  expect(matchClassroomForAge(edicaoNova, 5)).toEqual({ ok: true, classroom: cinco });
  expect(matchClassroomForAge(edicaoNova, 4)).toMatchObject({ ok: false, reason: "none" });
  expect(matchClassroomForAge(edicaoNova, 6)).toEqual({ ok: true, classroom: seisSete });
  expect(matchClassroomForAge(edicaoNova, 7)).toEqual({ ok: true, classroom: seisSete });
  expect(matchClassroomForAge(edicaoNova, 13)).toEqual({ ok: true, classroom: estagio });
  expect(matchClassroomForAge(edicaoNova, 15)).toEqual({ ok: true, classroom: estagio });
  expect(matchClassroomForAge(edicaoNova, 16)).toMatchObject({ ok: false, reason: "none" });
  expect(classroomPlacementMessage(4, { ok: false, reason: "none", classrooms: [] })).toBe("Não há turma para 4 anos na data da edição.");
  expect(classroomPlacementMessage(1, { ok: false, reason: "none", classrooms: [] })).toBe("Não há turma para 1 ano na data da edição.");
  expect(matchClassroomForAge(edicaoAntiga, 4)).toMatchObject({ ok: true, classroom: { id: "quatro" } });
  expect(matchClassroomForAge(edicaoAntiga, 5)).toMatchObject({ ok: true, classroom: { id: "quatro" } });
  expect(matchClassroomForAge(edicaoAntiga, 6)).toMatchObject({ ok: false, reason: "none" });
  expect(ageFitsClassroom(5, { minAge: null, maxAge: 5 })).toBe(false);
  expect(matchClassroomForAge([{ id: "sem", name: "Sem faixa", minAge: null, maxAge: null }], 5)).toMatchObject({ ok: false, reason: "none" });
  const sobrepostas = [cinco, { id: "infantil", name: "Infantil", minAge: 5, maxAge: 6 }];
  const conflito = matchClassroomForAge(sobrepostas, 5);
  expect(conflito).toMatchObject({ ok: false, reason: "conflict" });
  if (!conflito.ok) expect(classroomPlacementMessage(5, conflito)).toBe("Há mais de uma turma compatível com 5 anos na data da edição: 5 anos, Infantil. Ajuste as faixas antes de continuar.");
  expect(assignClassroomForAge(edicaoNova, 5, "all")).toEqual({ ok: true, classroom: cinco });
  expect(assignClassroomForAge(edicaoNova, 5, ["seis-sete"])).toEqual({ ok: false, message: "A idade na data da edição não corresponde à sua abrangência." });
  expect(assignClassroomForAge(sobrepostas, 5, ["cinco"]).ok).toBe(false);
  const turmas = [
    { id: "cinco", name: "5 anos", ageGroup: "5" },
    { id: "seis", name: "6 anos", ageGroup: "6" },
    { id: "estagio", name: "Estágio", ageGroup: "estagio" },
  ];
  expect(classroomsByLabel(turmas, "5").map((turma) => turma.id)).toEqual(["cinco"]);
  expect(classroomsByLabel(turmas, "6 anos").map((turma) => turma.id)).toEqual(["seis"]);
  expect(classroomsByLabel(turmas, "Estágio").map((turma) => turma.id)).toEqual(["estagio"]);
  expect(classroomsByLabel(turmas, "4-5")).toEqual([]);
  expect(classroomsByLabel(turmas, "13")).toEqual([]);
});

test("duplicate warning does not treat different children with the same birthday as the same person", () => {
  expect(duplicateReasons(
    { fullName: "Ana Souza", birthDate: "2018-05-02", guardianNames: ["Maria Souza"] },
    { fullName: "Ana Souza", birthDate: "2018-05-02", guardianNames: ["Maria Souza"] },
  )).toEqual([
    "O nome completo e a data de nascimento coincidem.",
    "Há um responsável em comum.",
  ]);
  expect(duplicateReasons(
    { fullName: "Bruno Lima", birthDate: "2018-05-02", guardianNames: [] },
    { fullName: "Ana Souza", birthDate: "2018-05-02", guardianNames: [] },
  )).toEqual([]);
});

test("waitlist keeps the original registration order", () => {
  const rows = [
    { id: "b", registeredAt: "2026-11-02T00:00:00.000Z", status: "WAITLISTED" },
    { id: "a", registeredAt: "2026-11-01T00:00:00.000Z", status: "RESERVED" },
    { id: "c", registeredAt: "2026-11-01T00:00:00.000Z", status: "WAITLISTED" },
  ];
  expect(orderedWaitlist(rows).map((row) => row.id)).toEqual(["c", "b"]);
});

test("schedule priority blocks only the shared audience", () => {
  const general: ActivityView = { id: "g", origin: "GENERAL", date: "2027-01-16", startTime: "09:00", endTime: "10:00", wholeEdition: false, teamId: null, classroomIds: ["room-6"], title: "Gincana", createdById: "coord" };
  const local: ActivityView = { ...general, id: "l", origin: "LOCAL", title: "Roda", createdById: "teacher" };
  const otherRoom: ActivityView = { ...local, id: "o", classroomIds: ["room-7"], title: "Outra" };
  const kitchen: ActivityView = { ...local, id: "k", classroomIds: [], teamId: "kitchen", title: "Preparo" };
  expect(scheduleDecision([general], local).type).toBe("blocked");
  expect(scheduleDecision([local], general).overshadowed.map((item) => item.id)).toEqual(["l"]);
  expect(scheduleDecision([otherRoom], local).type).toBe("ok");
  expect(audiencesOverlap(kitchen, otherRoom)).toBe(false);
  expect(scheduleDecision([kitchen], { ...kitchen, id: "new", title: "Outra equipe", teamId: "finance" }).localSignals).toEqual([]);
});

test("inter-sector tasks stay pending and only the executing side reopens them", () => {
  expect(taskStartsPending({ creatorRole: "CLASS_COORDINATOR", creatorTeamId: null, creatorClassroomId: "room", targetTeamId: "kitchen", targetClassroomId: null })).toBe(true);
  expect(taskStartsPending({ creatorRole: "CLASS_COORDINATOR", creatorTeamId: null, creatorClassroomId: "room", targetTeamId: null, targetClassroomId: "room" })).toBe(false);
  expect(taskStartsPending({ creatorRole: "COORDINATION", creatorTeamId: null, creatorClassroomId: null, targetTeamId: "kitchen", targetClassroomId: null })).toBe(false);
  expect(taskStartsPending({
    creatorRole: "OPERATIONAL", creatorTeamId: null, creatorClassroomId: null,
    creatorTeamIds: ["recreation"], creatorClassroomIds: ["room-10"],
    targetTeamId: null, targetClassroomId: "room-10",
  })).toBe(false);
  expect(taskStartsPending({
    creatorRole: "OPERATIONAL", creatorTeamId: null, creatorClassroomId: null,
    creatorTeamIds: ["recreation"], creatorClassroomIds: ["room-10"],
    targetTeamId: "kitchen", targetClassroomId: null,
  })).toBe(true);
  expect(executesTask({ role: "KITCHEN", teamId: "kitchen", classroomId: null }, { targetTeamId: "kitchen", targetClassroomId: null })).toBe(true);
  expect(executesTask({ role: "CLASS_COORDINATOR", teamId: null, classroomId: "room" }, { targetTeamId: "kitchen", targetClassroomId: null })).toBe(false);
  expect(canCancelTask({ userId: "author", role: "CLASS_COORDINATOR" }, { createdById: "author" })).toBe(true);
  expect(canCancelTask({ userId: "other", role: "KITCHEN" }, { createdById: "author" })).toBe(false);
});

test("kitchen totals do not treat two restrictions as two children", () => {
  const view = kitchenView([
    { id: "1", name: "Lia", classroom: "6 anos", present: true, restrictions: [{ key: "lactose", label: "Lactose", notes: null }, { key: "gluten", label: "Glúten", notes: null }] },
    { id: "2", name: "Bob", classroom: "6 anos", present: false, restrictions: [{ key: "lactose", label: "Lactose", notes: null }] },
    { id: "3", name: "Teo", classroom: "7 anos", present: true, restrictions: [] },
  ]);
  expect(view.summary).toEqual([{ key: "lactose", label: "Lactose", children: 1 }, { key: "gluten", label: "Glúten", children: 1 }]);
  expect(view.distinctChildren).toBe(1);
  expect(view.classrooms.flatMap((classroom) => classroom.cards.map((card) => card.name))).toEqual(["Lia"]);
});

test("ledger balance keeps reversal history in the sum", () => {
  expect(ledgerBalance([
    { direction: "OUT", amount: "40.00" },
    { direction: "IN", amount: "40.00" },
    { direction: "IN", amount: "10.50" },
  ])).toBe("10.50");
});

test("operating days helpers keep calendar weekends without timezone drift", () => {
  expect(isWeekendDate("2027-01-09")).toBe(true);
  expect(isWeekendDate("2027-01-10")).toBe(true);
  expect(isWeekendDate("2027-01-11")).toBe(false);
  expect(sortedUniqueDates(["2027-01-10", "2027-01-09", "2027-01-10"])).toEqual(["2027-01-09", "2027-01-10"]);
  expect(selectOperationalDay(["2027-01-16", "2027-01-17", "2027-01-23"], "2027-01-18")).toBe("2027-01-23");
  expect(defaultAgeReferenceDate(2027)).toBe(REFERENCE_EDITION_AGE_DATE);
  expect(defaultAgeReferenceDate(2028)).toBe("2028-01-09");
});

test("edition days classify weekdays as preparation and weekends as operation", () => {
  expect(editionDayKind("2027-01-12")).toBe("preparatory");
  expect(editionDayKind("2027-01-16")).toBe("operational");
  expect(editionDayKind("2027-01-17")).toBe("operational");
  expect(isPreparatoryDate("2027-01-12")).toBe(true);
  expect(isOperationalDate("2027-01-16")).toBe(true);
  expect(isOperationalDate("2027-01-17")).toBe(true);
  expect(editionDayKind("2027-13-40")).toBeNull();
  const days = ["2027-01-17", "2027-01-12", "2027-01-16", "2027-01-12"];
  expect(operationalEditionDays(days)).toEqual(["2027-01-16", "2027-01-17"]);
  expect(preparatoryEditionDays(days)).toEqual(["2027-01-12"]);
  expect(selectOperationalEditionDay(days, "2027-01-12")).toBe("2027-01-16");
  expect(operationalDayForModules(days, "2027-01-12", "2027-01-12")).toBe("2027-01-16");
  expect(operationalDayForModules(days, "2027-01-17", "2027-01-12")).toBe("2027-01-17");
  expect(todayInSaoPaulo(new Date("2027-01-16T02:30:00.000Z"))).toBe("2027-01-15");
  expect(editionDayKind("2027-01-16")).toBe("operational");
});
