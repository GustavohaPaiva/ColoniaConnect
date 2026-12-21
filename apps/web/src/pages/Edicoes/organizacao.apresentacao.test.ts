import { expect, test } from "vitest";
import { rotuloCoordenacao, rotuloMembros, rotuloOcupacao, rotuloVoluntarios, textoVazioEquipes, textoVazioTurmas } from "./organizacao.apresentacao";

test("os rótulos da organização descrevem ocupação, membros e vazios", () => {
  expect(rotuloMembros(0)).toBe("Nenhum membro ativo");
  expect(rotuloMembros(1)).toBe("1 membro ativo");
  expect(rotuloMembros(3)).toBe("3 membros ativos");
  expect(rotuloOcupacao(4, 20)).toBe("4 de 20");
  expect(rotuloVoluntarios(0)).toBe("Nenhum voluntário");
  expect(rotuloVoluntarios(1)).toBe("1 voluntário");
  expect(rotuloVoluntarios(3)).toBe("3 voluntários");
  expect(rotuloCoordenacao(null)).toBe("Sem coordenador");
  expect(rotuloCoordenacao("Ana Lima")).toBe("Ana Lima");
  expect(textoVazioTurmas(0)).toMatch(/ainda não tem turmas/);
  expect(textoVazioEquipes(0)).toMatch(/ainda não tem equipes/);
});
