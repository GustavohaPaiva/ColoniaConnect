import { expect, test } from "vitest";
import type { VolunteerNote } from "@colonia/shared";
import { horarioNota, notasMaisRecentes, observacoesSeparadas, resumoNota } from "./voluntarios.notas";

const observacao: VolunteerNote = {
  id: "1",
  kind: "OBSERVATION",
  title: "Acompanhamento da semana",
  description: "Chegou no horário combinado.",
  author: "Coordenação Geral",
  createdAt: "2027-01-16T15:30:00.000Z",
  edition: { id: "e1", name: "Colônia", year: 2027 },
};

const ocorrencia: VolunteerNote = {
  ...observacao,
  id: "2",
  kind: "OCCURRENCE",
  title: "Atraso na escala",
  createdAt: "2027-01-17T12:00:00.000Z",
};

test("o histórico mostra o registro mais recente primeiro e o horário de São Paulo", () => {
  expect(notasMaisRecentes([observacao, ocorrencia]).map((item) => item.id)).toEqual(["2", "1"]);
  expect(horarioNota(observacao.createdAt)).toMatch(/16\/01\/2027/);
  expect(resumoNota(observacao)).toMatchObject({
    titulo: "Acompanhamento da semana",
    autor: "Coordenação Geral",
    edicao: "Colônia 2027",
  });
});

test("observações e ocorrências permanecem em listas distintas", () => {
  expect(observacoesSeparadas([observacao], [ocorrencia])).toBe(true);
  expect(observacoesSeparadas([ocorrencia], [ocorrencia])).toBe(false);
});
