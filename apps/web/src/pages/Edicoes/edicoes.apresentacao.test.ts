import { expect, test } from "vitest";
import { anosSelecionaveis, celulasDoMesNoAno, diasRegistrados, podeConfirmarEncerramento, podeSelecionarDia, rotuloDataCompleta, rotuloDataCurta } from "./edicoes.apresentacao";
import { enderecoEdicao, identificadorValido, lerEnderecoEdicao } from "./edicoes.endereco";

test("calendar cells stay in the edition year and allow every weekday", () => {
  expect(podeSelecionarDia("2027-01-09", 2027)).toBe(true);
  expect(podeSelecionarDia("2027-01-11", 2027)).toBe(true);
  expect(podeSelecionarDia("2026-01-10", 2027)).toBe(false);
  const janeiro = celulasDoMesNoAno(2027, 0);
  expect(janeiro.some((celula) => celula.iso === "2027-01-09" && celula.noMes)).toBe(true);
  expect(rotuloDataCompleta("2027-01-09")).toContain("Sábado");
});

test("edition cards show only registered days, in chronological order", () => {
  expect(diasRegistrados([])).toEqual([]);
  expect(diasRegistrados(["2027-01-10", "2027-01-09", "2027-01-09", "nao-e-data"])).toEqual(["2027-01-09", "2027-01-10"]);
  expect(rotuloDataCurta("2027-01-09")).toBe("Sáb 09/jan");
  expect(rotuloDataCurta("2027-01-10")).toBe("Dom 10/jan");
});

test("year options stay inside 2000 and 2100 and start near the next edition", () => {
  const anos = anosSelecionaveis(2026);
  expect(anos[0]).toBe(2027);
  expect(anos[1]).toBe(2026);
  expect(Math.min(...anos)).toBe(2000);
  expect(Math.max(...anos)).toBe(2100);
  expect(new Set(anos).size).toBe(101);
  expect(anosSelecionaveis(1990)[0]).toBe(2000);
  expect(anosSelecionaveis(2100)[0]).toBe(2100);
  expect(anos.some((ano) => ano < 2000 || ano > 2100)).toBe(false);
});

test("edition deep links keep the selected edition query", () => {
  expect(identificadorValido("11111111-1111-4111-8111-111111111111")).toBe(true);
  expect(enderecoEdicao("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"))
    .toBe("/edicoes/11111111-1111-4111-8111-111111111111?edicao=22222222-2222-4222-8222-222222222222");
  expect(lerEnderecoEdicao("/edicoes/11111111-1111-4111-8111-111111111111", "?edicao=22222222-2222-4222-8222-222222222222"))
    .toEqual({ edicaoFichaId: "11111111-1111-4111-8111-111111111111", edicaoId: "22222222-2222-4222-8222-222222222222" });
});

test("o encerramento só confirma a palavra exata", () => {
  expect(podeConfirmarEncerramento("ENCERRAR")).toBe(true);
  expect(podeConfirmarEncerramento("encerrar")).toBe(false);
  expect(podeConfirmarEncerramento(" ENCERRAR")).toBe(false);
});
