import { expect, test } from "vitest";
import { faixaDaTurma, filtrarCriancasTurma, legendaTurmas, ocupacaoTurma, rotuloEdicao, rotuloFaixa, vagasDisponiveis } from "./inscricoes.apresentacao";

test("a legenda usa a quantidade visível da edição ou da turma coordenada", () => {
  expect(legendaTurmas(1, false)).toBe("Turma nesta edição");
  expect(legendaTurmas(9, false)).toBe("Turmas nesta edição");
  expect(legendaTurmas(0, false)).toBe("Turmas nesta edição");
  expect(legendaTurmas(1, true)).toBe("Turma sob sua coordenação");
  expect(legendaTurmas(0, true)).toBe("Turmas sob sua coordenação");
});

test("a faixa etária só aparece quando o nome da turma não a repete", () => {
  expect(faixaDaTurma("8 anos", 8, 8)).toBeNull();
  expect(faixaDaTurma("4 e 5 anos", 4, 5)).toBeNull();
  expect(faixaDaTurma("Estágio", 13, 15)).toBe("13 a 15 anos");
});

test("o rótulo da edição não repete o ano que já está no nome", () => {
  expect(rotuloEdicao("Colônia de Férias 2027", 2027)).toBe("Colônia de Férias 2027");
  expect(rotuloEdicao("Colônia de Férias", 2027)).toBe("Colônia de Férias 2027");
});

test("a ocupação considera confirmadas e reservadas, limitada à capacidade", () => {
  expect(ocupacaoTurma(5, 3, 20)).toBe(40);
  expect(ocupacaoTurma(15, 10, 20)).toBe(100);
  expect(ocupacaoTurma(0, 0, 20)).toBe(0);
  expect(ocupacaoTurma(2, 1, 0)).toBe(0);
});

test("as vagas livres descontam só confirmações e reservas", () => {
  expect(rotuloFaixa(8, 8)).toBe("8 anos");
  expect(rotuloFaixa(13, 15)).toBe("13 a 15 anos");
  expect(rotuloFaixa(null, 8)).toBeNull();
  expect(vagasDisponiveis(5, 3, 20)).toBe(12);
  expect(vagasDisponiveis(15, 10, 20)).toBe(0);
  expect(vagasDisponiveis(0, 0, 0)).toBe(0);
  expect(filtrarCriancasTurma(
    [{ fullName: "Ana Lima", status: "CONFIRMED" }, { fullName: "Bia Souza", status: "WAITLISTED" }],
    "ana",
    "CONFIRMED",
  )).toEqual([{ fullName: "Ana Lima", status: "CONFIRMED" }]);
});
