import { expect, test } from "vitest";
import { diasDaEdicao, ordenarAtividades, rotuloDiaColonia, selecionarDiaColonia } from "./painel.apresentacao";

test("o dia inicial é hoje, o próximo dia da colônia ou o último que já passou", () => {
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-01-18")).toBe("2027-01-18");
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-01-01")).toBe("2027-01-16");
  expect(selecionarDiaColonia("2027-01-16", "2027-01-20", "2027-02-01")).toBe("2027-01-20");
  expect(selecionarDiaColonia("2027-01-20", "2027-01-16", "2027-01-18")).toBe("");
  expect(diasDaEdicao("2027-01-16", "2027-01-18")).toEqual(["2027-01-16", "2027-01-17", "2027-01-18"]);
});

test("o rótulo usa o dia da semana da data civil, no fuso de São Paulo", () => {
  expect(rotuloDiaColonia("2026-12-07")).toMatchObject({ semana: "Segunda", data: "07/12", acessivel: "segunda-feira, 07/12/2026" });
  expect(rotuloDiaColonia("2027-01-16")?.semana).toBe("Sábado");
  expect(rotuloDiaColonia("2027-13-40")).toBeNull();
});

test("as atividades ficam em ordem cronológica", () => {
  const ordenadas = ordenarAtividades([
    { id: "c", title: "Lanche", startTime: "10:00", endTime: "10:20" },
    { id: "b", title: "Roda", startTime: "09:00", endTime: null },
    { id: "a", title: "Chegada", startTime: "09:00", endTime: "09:20" },
  ]);
  expect(ordenadas.map((item) => item.id)).toEqual(["a", "b", "c"]);
});
