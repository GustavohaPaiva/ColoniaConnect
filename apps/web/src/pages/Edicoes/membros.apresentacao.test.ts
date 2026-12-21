import type { DistributionPerson } from "@colonia/shared";
import { expect, test } from "vitest";
import {
  filtrarPessoasMembros,
  rascunhoDosMembros,
  rascunhoMudou,
  resumoDoRascunho,
} from "./membros.apresentacao";

const ana = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const bruno = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const sala = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const pessoas: DistributionPerson[] = [
  {
    volunteerId: ana,
    fullName: "Ana Lima",
    participations: [{ id: "1", participationFunction: "MONITOR", active: true, destination: { kind: "classroom", id: sala, name: "6 anos", active: true } }],
  },
  { volunteerId: bruno, fullName: "Bruno Costa", participations: [] },
];

test("o rascunho preserva seleção na busca e resume inclusões, alterações e remoções", () => {
  const inicial = rascunhoDosMembros([{ volunteerId: ana, participationFunction: "MONITOR" }]);
  const atual = new Map(inicial);
  atual.set(bruno, "VOLUNTEER");
  atual.set(ana, "SUPPORT");
  expect(rascunhoMudou(atual, inicial)).toBe(true);
  expect(filtrarPessoasMembros(pessoas, "bruno", "todos", atual).map((item) => item.volunteerId)).toEqual([bruno]);
  expect(filtrarPessoasMembros(pessoas, "", "selecionados", atual)).toHaveLength(2);
  expect(filtrarPessoasMembros(pessoas, "", "nao-distribuidos", atual).map((item) => item.volunteerId)).toEqual([bruno]);
  expect(resumoDoRascunho(pessoas, inicial, atual)).toEqual({
    inclusoes: ["Bruno Costa · Voluntário"],
    alteracoes: ["Ana Lima · Monitor → Apoio"],
    remocoes: [],
  });
  atual.delete(ana);
  expect(resumoDoRascunho(pessoas, inicial, atual).remocoes).toEqual(["Ana Lima"]);
});
