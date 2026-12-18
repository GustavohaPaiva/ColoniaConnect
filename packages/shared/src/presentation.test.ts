import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import {
  classroomsByLabel,
  comparePresentationAssignments,
  interpretarLinhaResponsavel,
  presentationAssignmentSchema,
  samePresentationAssignment,
} from "./index.js";

const turma = "11111111-1111-4111-8111-111111111111";
const outra = "22222222-2222-4222-8222-222222222222";

test("música e teatro exigem turma e dispensam momento e nome livre", () => {
  expect(presentationAssignmentSchema.parse({
    date: "2027-01-10", kind: "MUSIC", classroomId: turma,
  })).toEqual({ date: "2027-01-10", kind: "MUSIC", prayerMoment: null, classroomId: turma, freeResponsible: null });
  expect(presentationAssignmentSchema.safeParse({ date: "2027-01-10", kind: "THEATER" }).success).toBe(false);
  expect(presentationAssignmentSchema.safeParse({
    date: "2027-01-10", kind: "MUSIC", classroomId: turma, freeResponsible: "Ana Souza",
  }).success).toBe(false);
  expect(presentationAssignmentSchema.safeParse({
    date: "2027-01-10", kind: "THEATER", classroomId: turma, prayerMoment: "LUNCH",
  }).success).toBe(false);
});

test("oração aceita turma ou nome livre, nunca os dois nem nenhum", () => {
  expect(presentationAssignmentSchema.parse({
    date: "2027-01-09", kind: "PRAYER", prayerMoment: "AFTERNOON_SNACK", classroomId: turma,
  })).toMatchObject({ prayerMoment: "AFTERNOON_SNACK", classroomId: turma, freeResponsible: null });
  expect(presentationAssignmentSchema.parse({
    date: "2027-01-09", kind: "PRAYER", prayerMoment: "OPENING", freeResponsible: "  Maria Souza  ",
  })).toMatchObject({ classroomId: null, freeResponsible: "Maria Souza" });
  const ambos = presentationAssignmentSchema.safeParse({
    date: "2027-01-09", kind: "PRAYER", prayerMoment: "LUNCH", classroomId: turma, freeResponsible: "Maria Souza",
  });
  const nenhum = presentationAssignmentSchema.safeParse({
    date: "2027-01-09", kind: "PRAYER", prayerMoment: "LUNCH",
  });
  const semMomento = presentationAssignmentSchema.safeParse({
    date: "2027-01-09", kind: "PRAYER", classroomId: turma,
  });
  expect(ambos.success).toBe(false);
  expect(nenhum.success).toBe(false);
  expect(semMomento.success).toBe(false);
  if (!ambos.success) expect(ambos.error.issues[0]?.message).toMatch(/Não use os dois/);
  if (!nenhum.success) expect(nenhum.error.issues[0]?.message).toMatch(/turma ou informe/);
  if (!semMomento.success) expect(semMomento.error.issues[0]?.message).toMatch(/momento/);
});

test("a cópia exata coincide pelo nome livre normalizado, e outra turma no mesmo momento não", () => {
  const base = { date: "2027-01-09", kind: "PRAYER", prayerMoment: "LUNCH", classroomId: null, freeResponsible: "Maria Souza" };
  expect(samePresentationAssignment(base, { ...base, freeResponsible: "  maria   souza " })).toBe(true);
  expect(samePresentationAssignment(base, { ...base, classroomId: turma, freeResponsible: null })).toBe(false);
  expect(samePresentationAssignment(
    { date: "2027-01-10", kind: "MUSIC", prayerMoment: null, classroomId: turma, freeResponsible: null },
    { date: "2027-01-10", kind: "MUSIC", prayerMoment: null, classroomId: outra, freeResponsible: null },
  )).toBe(false);
});

test("a ordem de consulta segue data, momento e responsável", () => {
  const itens = [
    { id: "b", date: "2027-01-10", prayerMoment: "BREAKFAST" as const, classroomName: "6 anos", freeResponsible: null },
    { id: "a", date: "2027-01-09", prayerMoment: "AFTERNOON_SNACK" as const, classroomName: "12 anos", freeResponsible: null },
    { id: "c", date: "2027-01-10", prayerMoment: "OPENING" as const, classroomName: null, freeResponsible: "Ana" },
  ];
  expect(itens.slice().sort(comparePresentationAssignments).map((item) => item.id)).toEqual(["a", "c", "b"]);
});

test("o CSV encontra a turma da edição pelo nome ou pela faixa gravada", () => {
  const turmas = [
    { id: "doze", name: "12 anos", ageGroup: "12" },
    { id: "seis", name: "6 anos", ageGroup: "6" },
    { id: "estagio", name: "Estágio", ageGroup: "estagio" },
    { id: "cinco", name: "5 anos", ageGroup: "5" },
  ];
  expect(classroomsByLabel(turmas, "12").map((turma) => turma.id)).toEqual(["doze"]);
  expect(classroomsByLabel(turmas, "6 anos").map((turma) => turma.id)).toEqual(["seis"]);
  expect(classroomsByLabel(turmas, "Estágio").map((turma) => turma.ageGroup)).toEqual(["estagio"]);
  expect(classroomsByLabel(turmas, "5").map((turma) => turma.name)).toEqual(["5 anos"]);
  expect(classroomsByLabel(turmas, "4-5")).toEqual([]);
  expect(classroomsByLabel(turmas, "13")).toEqual([]);
});

test("o CSV parcial de 2027 tem cinco atribuições válidas e nenhuma fora do arquivo", () => {
  const caminho = join(dirname(fileURLToPath(import.meta.url)), "../../../apps/responsaveis_colonia_2027_parcial.csv");
  const linhas = readFileSync(caminho, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  expect(linhas[0]).toBe("data;tipo;momento_oracao;turma;responsavel_livre;observacao");
  const dados = linhas.slice(1).filter((linha) => linha.trim());
  expect(dados).toHaveLength(5);
  const interpretadas = dados.map((linha) => {
    const [data, tipo, momentoOracao, turmaCsv, responsavelLivre] = linha.split(";");
    return interpretarLinhaResponsavel({
      data: data ?? "", tipo: tipo ?? "", momentoOracao: momentoOracao ?? "", turma: turmaCsv ?? "", responsavelLivre: responsavelLivre ?? "",
    });
  });
  expect(interpretadas.every((item) => item.ok)).toBe(true);
  if (interpretadas.every((item) => item.ok)) {
    expect(interpretadas.map((item) => `${item.value.date}|${item.value.kind}|${item.value.prayerMoment ?? ""}|${item.value.ageGroup}`)).toEqual([
      "2027-01-09|PRAYER|AFTERNOON_SNACK|12",
      "2027-01-10|PRAYER|AFTERNOON_SNACK|10",
      "2027-01-10|MUSIC||6",
      "2027-01-10|THEATER||11",
      "2027-01-17|PRAYER|BREAKFAST|6",
    ]);
  }
});
