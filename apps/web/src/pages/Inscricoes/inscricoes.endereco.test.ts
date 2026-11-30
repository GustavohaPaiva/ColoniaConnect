import { expect, test } from "vitest";
import { caminhoPublicado } from "../../lib/caminho";
import { enderecoTurma, lerEnderecoTurma } from "./inscricoes.endereco";

const turma = "6f1e0c2a-4b7d-4a1e-9c3b-8d2e5f7a1b90";
const edicao = "2bd329d2-88f5-4ca8-a3ee-bd724be9aad6";

test("monta e lê o endereço da turma com a edição", () => {
  const endereco = enderecoTurma(turma, edicao);
  const [caminho, consulta] = endereco.split("?");
  expect(lerEnderecoTurma(caminho, consulta)).toEqual({ turmaId: turma, edicaoId: edicao });
});

test("ignora caminho que não é turma e preserva identificador inválido", () => {
  expect(lerEnderecoTurma("/", "")).toEqual({ turmaId: "", edicaoId: "" });
  expect(lerEnderecoTurma("/criancas/abc", "edicao=1")).toEqual({ turmaId: "", edicaoId: "1" });
  expect(lerEnderecoTurma("/turmas/nao-e-uuid", "edicao=abc")).toEqual({ turmaId: "nao-e-uuid", edicaoId: "abc" });
});

test("lê a turma publicada dentro do repositório no GitHub Pages", () => {
  const base = "/ColoniaConnect/";
  const endereco = caminhoPublicado(enderecoTurma(turma, edicao), base);
  const [caminho, consulta] = endereco.split("?");
  expect(lerEnderecoTurma(caminho, consulta, base)).toEqual({ turmaId: turma, edicaoId: edicao });
});
