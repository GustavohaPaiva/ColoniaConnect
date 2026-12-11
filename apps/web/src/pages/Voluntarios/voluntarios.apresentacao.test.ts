import { expect, test } from "vitest";
import { formatarTelefone, gradeCartoes, gradeEndereco, gradeFormulario, linhaParticipacao, mascaraTelefone, situacaoDe } from "./voluntarios.apresentacao";
import { enderecoFicha, identificadorValido, lerEnderecoFicha } from "./voluntarios.endereco";
import { caminhoPublicado } from "../../lib/caminho";

const voluntario = "6f1e0c2a-4b7d-4a1e-9c3b-8d2e5f7a1b90";
const edicao = "2bd329d2-88f5-4ca8-a3ee-bd724be9aad6";

test("o card resume a participação sem dados sensíveis e a grade quebra em telas menores", () => {
  expect(situacaoDe(null)).toBe("NONE");
  expect(situacaoDe({ active: true })).toBe("ACTIVE");
  expect(situacaoDe({ active: false })).toBe("INACTIVE");
  expect(linhaParticipacao(null)).toBe("Sem atribuição nesta edição");
  expect(linhaParticipacao({ role: "MONITOR", teamName: "Cozinha", classroomName: null })).toBe("Monitor · Cozinha");
  expect(linhaParticipacao({ role: "CLASS_COORDINATOR", teamName: null, classroomName: "6 anos" })).toBe("Coordenador de turma · 6 anos");
  expect(gradeCartoes).toContain("md:grid-cols-2");
  expect(gradeCartoes).toContain("xl:grid-cols-3");
  expect(gradeFormulario).toContain("sm:grid-cols-2");
  expect(gradeEndereco).toContain("sm:grid-cols-");
  expect(mascaraTelefone("11987654321")).toBe("(11) 98765-4321");
  expect(mascaraTelefone("1133334444")).toBe("(11) 3333-4444");
  expect(formatarTelefone("11987654321")).toBe("(11) 98765-4321");
});

test("monta e lê o endereço da ficha do voluntário", () => {
  const endereco = enderecoFicha(voluntario, edicao);
  const [caminho, consulta] = endereco.split("?");
  expect(lerEnderecoFicha(caminho, consulta)).toEqual({ voluntarioId: voluntario, edicaoId: edicao });
  expect(identificadorValido(voluntario)).toBe(true);
  expect(lerEnderecoFicha("/", "")).toEqual({ voluntarioId: "", edicaoId: "" });
  const publicado = caminhoPublicado(enderecoFicha(voluntario, edicao), "/ColoniaConnect/");
  const [caminhoPublicadoFicha, consultaPublicada] = publicado.split("?");
  expect(lerEnderecoFicha(caminhoPublicadoFicha, consultaPublicada, "/ColoniaConnect/")).toEqual({ voluntarioId: voluntario, edicaoId: edicao });
});
