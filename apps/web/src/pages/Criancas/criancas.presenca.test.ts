import { expect, test } from "vitest";
import { quantidadePresencas } from "./criancas.presenca";

test("a ficha conta presenças e ignora ausências quando recebe as marcações", () => {
  expect(quantidadePresencas([
    { status: "PRESENT" },
    { status: "ABSENT" },
    { status: "PRESENT" },
  ])).toBe(2);
  expect(quantidadePresencas([{ status: "ABSENT" }])).toBe(0);
  expect(quantidadePresencas(3)).toBe(3);
  expect(quantidadePresencas(undefined)).toBe(0);
});
