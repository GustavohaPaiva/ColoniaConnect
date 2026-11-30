import { expect, test } from "vitest";
import { caminhoInterno, caminhoPublicado } from "./caminho";

const base = "/ColoniaConnect/";

test("na raiz do servidor o endereço não ganha prefixo", () => {
  expect(caminhoInterno("/criancas/abc", "/")).toBe("/criancas/abc");
  expect(caminhoInterno("/", "/")).toBe("/");
  expect(caminhoPublicado("/", "/")).toBe("/");
  expect(caminhoPublicado("/criancas/abc?edicao=1", "/")).toBe("/criancas/abc?edicao=1");
});

test("no GitHub Pages o prefixo do repositório entra e sai do endereço", () => {
  expect(caminhoPublicado("/", base)).toBe("/ColoniaConnect/");
  expect(caminhoPublicado("/criancas/abc?edicao=1", base)).toBe("/ColoniaConnect/criancas/abc?edicao=1");
  expect(caminhoInterno("/ColoniaConnect/criancas/abc", base)).toBe("/criancas/abc");
  expect(caminhoInterno("/ColoniaConnect/", base)).toBe("/");
  expect(caminhoInterno("/ColoniaConnect", base)).toBe("/");
});
