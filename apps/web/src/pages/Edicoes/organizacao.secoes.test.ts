import { expect, test } from "vitest";
import { estadoInicialSecoes, lerEstadoSecoes } from "./organizacao.secoes";

test("no desktop as seções começam abertas e no celular distribuição e permissões começam recolhidas", () => {
  expect(estadoInicialSecoes(false)).toEqual({ turmas: true, distribuicao: true, usuarios: true });
  expect(estadoInicialSecoes(true)).toEqual({ turmas: true, distribuicao: false, usuarios: false });
  expect(lerEstadoSecoes(null, true)).toEqual({ turmas: true, distribuicao: false, usuarios: false });
  expect(lerEstadoSecoes(JSON.stringify({ turmas: false, distribuicao: true, usuarios: false }), false)).toEqual({
    turmas: false,
    distribuicao: true,
    usuarios: false,
  });
});
