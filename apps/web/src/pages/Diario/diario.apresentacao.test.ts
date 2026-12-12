import { expect, test } from "vitest";
import {
  alternarRelato,
  classesAcoesRelato,
  classesLinhaRelato,
  diaDoRelato,
  horarioRelato,
  podeCriarRelato,
  podeVerDiario,
  rascunhoValido,
  relatosDoDia,
  resumoRelato,
  tituloDoRelato,
} from "./diario.apresentacao";
import type { RelatoResumo } from "./diario.types";

function relato(parcial: Partial<RelatoResumo> = {}): RelatoResumo {
  return {
    id: parcial.id ?? "relato-1",
    date: parcial.date ?? "2027-01-12",
    kind: parcial.kind ?? "ACTIVITY",
    title: parcial.title ?? "Roda-gigante",
    authorName: parcial.authorName ?? "Ana Souza",
    createdAt: parcial.createdAt ?? "2027-01-13T11:40:00.000Z",
    updatedAt: parcial.updatedAt ?? "2027-01-13T11:40:00.000Z",
    withdrawnAt: parcial.withdrawnAt ?? null,
    editable: parcial.editable ?? true,
    withdrawable: parcial.withdrawable ?? true,
    deletable: parcial.deletable ?? true,
  };
}

test("only coordination and the class coordinator see the diary", () => {
  expect(podeVerDiario("COORDINATION")).toBe(true);
  expect(podeVerDiario("CLASS_COORDINATOR")).toBe(true);
  for (const papel of ["KITCHEN", "FINANCE", "PURCHASING", "RECREATION", "MONITOR", "REGISTRATION"]) {
    expect(podeVerDiario(papel)).toBe(false);
    expect(podeCriarRelato(papel, false, ["2027-01-09"], "2027-01-09")).toBe(false);
  }
});

test("new entries follow the official day and a closed edition stays read only", () => {
  const dias = ["2027-01-09", "2027-01-10"];
  expect(podeCriarRelato("COORDINATION", false, dias, "2027-01-09")).toBe(true);
  expect(podeCriarRelato("CLASS_COORDINATOR", false, dias, "2027-01-11")).toBe(false);
  expect(podeCriarRelato("COORDINATION", true, dias, "2027-01-09")).toBe(false);
  expect(podeCriarRelato("COORDINATION", false, [], "2027-01-09")).toBe(false);
});

test("the selected day shows only that day's entries", () => {
  const relatos = [relato({ id: "manha", date: "2027-01-09" }), relato({ id: "tarde", date: "2027-01-10" }), relato({ id: "outro", date: "2027-01-09", title: "Lanche" })];
  expect(relatosDoDia(relatos, "2027-01-09").map((item) => item.id)).toEqual(["manha", "outro"]);
  expect(relatosDoDia(relatos, "2027-01-16")).toEqual([]);
});

test("opening one card closes the previous card", () => {
  expect(alternarRelato(null, "manha")).toBe("manha");
  expect(alternarRelato("manha", "tarde")).toBe("tarde");
  expect(alternarRelato("tarde", "tarde")).toBe(null);
});

test("the collapsed card keeps the colony day even when the entry was written later", () => {
  const visivel = resumoRelato(relato({ withdrawnAt: "2027-01-13T12:00:00.000Z" }));
  expect(visivel).toEqual({
    titulo: "Roda-gigante",
    tipo: "Atividade",
    autor: "Ana Souza",
    horario: horarioRelato("2027-01-13T11:40:00.000Z"),
    dia: "12/01/2027",
    retirado: true,
  });
  expect(visivel).not.toHaveProperty("body");
  expect(horarioRelato("2027-01-13T11:40:00.000Z")).toContain("08:40");
  expect(horarioRelato("2027-01-13T11:40:00.000Z")).not.toContain("11:40");
  expect(diaDoRelato("2027-01-12")).toBe("12/01/2027");
});

test("the diary cards stack on narrow screens and sit in a row from the small breakpoint", () => {
  expect(classesLinhaRelato).toContain("flex-col");
  expect(classesLinhaRelato).toContain("sm:flex-row");
  expect(classesAcoesRelato).toContain("flex-col");
  expect(classesAcoesRelato).toContain("sm:flex-row");
});

test("a draft is the text of the report, and the first line becomes the title", () => {
  expect(rascunhoValido({ kind: "OBSERVATION", title: "", body: "  O grupo comeu junto.  " })).toBe(true);
  expect(rascunhoValido({ kind: "OBSERVATION", title: "", body: "Oi" })).toBe(true);
  expect(rascunhoValido({ kind: "OBSERVATION", title: "Almoço", body: "   " })).toBe(false);
  expect(tituloDoRelato("Chegada\nO grupo entrou junto.")).toBe("Chegada");
  expect(tituloDoRelato("  Lanche da tarde  ")).toBe("Lanche da tarde");
});
