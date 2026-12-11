import { expect, test } from "vitest";
import { celulasDoMesNoAno, podeSelecionarDia, rotuloDataCompleta } from "./edicoes.apresentacao";
import { enderecoEdicao, identificadorValido, lerEnderecoEdicao } from "./edicoes.endereco";

test("calendar cells stay in the edition year and block weekdays", () => {
  expect(podeSelecionarDia("2027-01-09", 2027)).toBe(true);
  expect(podeSelecionarDia("2027-01-11", 2027)).toBe(false);
  expect(podeSelecionarDia("2026-01-10", 2027)).toBe(false);
  const janeiro = celulasDoMesNoAno(2027, 0);
  expect(janeiro.some((celula) => celula.iso === "2027-01-09" && celula.noMes)).toBe(true);
  expect(rotuloDataCompleta("2027-01-09")).toContain("Sábado");
});

test("edition deep links keep the selected edition query", () => {
  expect(identificadorValido("11111111-1111-4111-8111-111111111111")).toBe(true);
  expect(enderecoEdicao("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"))
    .toBe("/edicoes/11111111-1111-4111-8111-111111111111?edicao=22222222-2222-4222-8222-222222222222");
  expect(lerEnderecoEdicao("/edicoes/11111111-1111-4111-8111-111111111111", "?edicao=22222222-2222-4222-8222-222222222222"))
    .toEqual({ edicaoFichaId: "11111111-1111-4111-8111-111111111111", edicaoId: "22222222-2222-4222-8222-222222222222" });
});
