import { expect, test } from "vitest";
import { caminhoPublicado } from "../../lib/caminho";
import { enderecoFicha, identificadorValido, lerEnderecoFicha } from "./criancas.endereco";

const crianca = "6f1e0c2a-4b7d-4a1e-9c3b-8d2e5f7a1b90";
const edicao = "2bd329d2-88f5-4ca8-a3ee-bd724be9aad6";

test("monta e lê o endereço da ficha com a edição", () => {
  const endereco = enderecoFicha(crianca, edicao);
  const [caminho, consulta] = endereco.split("?");
  expect(lerEnderecoFicha(caminho, consulta)).toEqual({ criancaId: crianca, edicaoId: edicao });
});

test("ignora caminho que não é ficha e guarda identificador inválido para a página tratar", () => {
  expect(lerEnderecoFicha("/", "")).toEqual({ criancaId: "", edicaoId: "" });
  expect(lerEnderecoFicha("/criancas/nao-e-uuid", "edicao=abc")).toEqual({ criancaId: "nao-e-uuid", edicaoId: "abc" });
  expect(identificadorValido(crianca)).toBe(true);
  expect(identificadorValido("nao-e-uuid")).toBe(false);
});

test("lê a ficha publicada dentro do repositório no GitHub Pages", () => {
  const base = "/ColoniaConnect/";
  const endereco = caminhoPublicado(enderecoFicha(crianca, edicao), base);
  const [caminho, consulta] = endereco.split("?");
  expect(lerEnderecoFicha(caminho, consulta, base)).toEqual({ criancaId: crianca, edicaoId: edicao });
});
