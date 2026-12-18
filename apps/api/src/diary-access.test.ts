import { expect, test } from "vitest";
import { podeAlterarRelato, podeExcluirRelato } from "./diary-access.js";

const autor = "autor";
const outro = "outro";

test("quem modera altera qualquer relato aberto e ninguém altera um relato retirado", () => {
  expect(podeAlterarRelato(true, autor, outro, false)).toBe(true);
  expect(podeAlterarRelato(true, autor, autor, false)).toBe(true);
  expect(podeAlterarRelato(true, autor, outro, true)).toBe(false);
});

test("sem moderação, somente o autor altera o próprio relato", () => {
  expect(podeAlterarRelato(false, autor, autor, false)).toBe(true);
  expect(podeAlterarRelato(false, autor, outro, false)).toBe(false);
  expect(podeAlterarRelato(false, autor, autor, true)).toBe(false);
});

test("a exclusão remove o relato mesmo depois de retirado", () => {
  expect(podeExcluirRelato(true, autor, outro)).toBe(true);
  expect(podeExcluirRelato(false, autor, autor)).toBe(true);
  expect(podeExcluirRelato(false, autor, outro)).toBe(false);
});
