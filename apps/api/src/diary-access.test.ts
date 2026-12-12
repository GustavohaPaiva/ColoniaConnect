import { expect, test } from "vitest";
import { podeAlterarRelato, podeExcluirRelato } from "./diary-access.js";

const autor = "autor";
const outro = "outro";

test("coordination edits any open entry and nobody edits a withdrawn one", () => {
  expect(podeAlterarRelato("COORDINATION", autor, outro, false)).toBe(true);
  expect(podeAlterarRelato("COORDINATION", autor, autor, false)).toBe(true);
  expect(podeAlterarRelato("COORDINATION", autor, outro, true)).toBe(false);
});

test("a class coordinator edits only entries they authored", () => {
  expect(podeAlterarRelato("CLASS_COORDINATOR", autor, autor, false)).toBe(true);
  expect(podeAlterarRelato("CLASS_COORDINATOR", autor, outro, false)).toBe(false);
  expect(podeAlterarRelato("CLASS_COORDINATOR", autor, autor, true)).toBe(false);
});

test("deletion removes the entry even after it was withdrawn", () => {
  expect(podeExcluirRelato("COORDINATION", autor, outro)).toBe(true);
  expect(podeExcluirRelato("CLASS_COORDINATOR", autor, autor)).toBe(true);
  expect(podeExcluirRelato("CLASS_COORDINATOR", autor, outro)).toBe(false);
});

test("other roles cannot edit or delete the diary", () => {
  for (const papel of ["KITCHEN", "PURCHASING", "RECREATION", "FINANCE", "REGISTRATION", "MONITOR"]) {
    expect(podeAlterarRelato(papel, autor, autor, false)).toBe(false);
    expect(podeExcluirRelato(papel, autor, autor)).toBe(false);
  }
});
