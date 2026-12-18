import type { DistributionPerson } from "@colonia/shared";
import { expect, test } from "vitest";
import { aplicarFiltros, coordenadorAtivoNoDestino, filtrosDistribuicaoIniciais, jaParticipaAtivo, pessoaPassaFiltro } from "./distribuicao.apresentacao";

const sala = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const cozinha = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ana = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const bruno = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const pessoas: DistributionPerson[] = [
  {
    volunteerId: ana,
    fullName: "Ágata Lima",
    participations: [
      { id: "1", participationFunction: "MONITOR", active: true, destination: { kind: "classroom", id: sala, name: "6 anos", active: true } },
      { id: "2", participationFunction: "VOLUNTEER", active: true, destination: { kind: "team", id: cozinha, name: "Cozinha", active: true } },
    ],
  },
  {
    volunteerId: bruno,
    fullName: "Bruno Costa",
    participations: [
      { id: "3", participationFunction: "COORDINATOR", active: false, destination: { kind: "classroom", id: sala, name: "6 anos", active: true } },
    ],
  },
];

test("os filtros se combinam e a ordenação é alfabética", () => {
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, nome: "agata" })).toBe(true);
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, classroomId: sala, funcao: "VOLUNTEER" })).toBe(false);
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, classroomId: sala, funcao: "MONITOR" })).toBe(true);
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, classroomId: sala, teamId: cozinha })).toBe(true);
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, classroomId: sala, funcao: "MONITOR", teamId: cozinha })).toBe(false);
  expect(pessoaPassaFiltro(pessoas[0]!, { ...filtrosDistribuicaoIniciais, multiplas: true, distribuidos: true })).toBe(true);
  expect(pessoaPassaFiltro(pessoas[1]!, { ...filtrosDistribuicaoIniciais, naoDistribuidos: true, funcao: "COORDINATOR" })).toBe(true);
  expect(pessoaPassaFiltro(pessoas[1]!, { ...filtrosDistribuicaoIniciais, distribuidos: true, naoDistribuidos: true })).toBe(false);
  expect(aplicarFiltros(pessoas, filtrosDistribuicaoIniciais, "az").map((pessoa) => pessoa.fullName)).toEqual(["Ágata Lima", "Bruno Costa"]);
  expect(aplicarFiltros(pessoas, filtrosDistribuicaoIniciais, "za").map((pessoa) => pessoa.fullName)).toEqual(["Bruno Costa", "Ágata Lima"]);
  expect(aplicarFiltros(pessoas, { ...filtrosDistribuicaoIniciais, classroomId: sala, funcao: "MONITOR" }, "az")[0]?.participations).toHaveLength(2);
  expect(jaParticipaAtivo(pessoas[0]!, { kind: "team", id: cozinha })).toBe(true);
  expect(coordenadorAtivoNoDestino(pessoas, { kind: "classroom", id: sala })).toBeNull();
});
