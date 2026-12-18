import { expect, test } from "vitest";
import { filtrarPorSituacao, rotuloCoordenacao, rotuloMembros, rotuloOcupacao, rotuloVoluntarios, textoVazioEquipes, textoVazioTurmas } from "./organizacao.apresentacao";

const itens = [
  { id: "a", active: true },
  { id: "b", active: false },
];

test("o filtro separa registros ativos e inativos", () => {
  expect(filtrarPorSituacao(itens, "ativas").map((item) => item.id)).toEqual(["a"]);
  expect(filtrarPorSituacao(itens, "inativas").map((item) => item.id)).toEqual(["b"]);
  expect(filtrarPorSituacao(itens, "todas")).toHaveLength(2);
  expect(rotuloMembros(0)).toBe("Nenhum membro ativo");
  expect(rotuloMembros(1)).toBe("1 membro ativo");
  expect(rotuloMembros(3)).toBe("3 membros ativos");
  expect(rotuloOcupacao(4, 20)).toBe("4 de 20");
  expect(rotuloVoluntarios(0)).toBe("Nenhum voluntário");
  expect(rotuloVoluntarios(1)).toBe("1 voluntário");
  expect(rotuloVoluntarios(3)).toBe("3 voluntários");
  expect(rotuloCoordenacao(null)).toBe("Sem coordenador");
  expect(rotuloCoordenacao("Ana Lima")).toBe("Ana Lima");
  expect(textoVazioTurmas(0, "ativas")).toMatch(/ainda não tem turmas/);
  expect(textoVazioTurmas(2, "inativas")).toBe("Nenhuma turma inativa.");
  expect(textoVazioEquipes(0, "todas")).toMatch(/ainda não tem equipes/);
});
