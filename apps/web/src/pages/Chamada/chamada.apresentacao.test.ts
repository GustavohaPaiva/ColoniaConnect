import { expect, test } from "vitest";
import { legacyGrants } from "@colonia/shared";
import {
  chamadaConcluida,
  chamadaInconsistente,
  diaPermiteRegistro,
  gruposEquipe,
  opcoesDiaChamada,
  podeAcompanharCriancas,
  podeAcompanharEquipe,
  podeEncerrarChamada,
  podeMarcarChamada,
  podeMarcarEquipe,
  podeReabrirChamada,
  podeRegistrarVisitantes,
  resumirChamadas,
  resumirEquipe,
  semTurmaVinculada,
  situacaoChamada,
} from "./chamada.apresentacao";
import type { ChamadaTurma, PessoaEquipe } from "./chamada.types";

function chamada(parcial: Partial<ChamadaTurma> & Pick<ChamadaTurma, "closed" | "complete">): ChamadaTurma {
  const concluded = parcial.concluded ?? (parcial.closed && parcial.complete);
  const inconsistent = parcial.inconsistent ?? (parcial.closed && !parcial.complete);
  return {
    id: parcial.id ?? "turma",
    name: parcial.name ?? "Turma",
    capacity: 20,
    closed: parcial.closed,
    present: parcial.present ?? 0,
    absent: parcial.absent ?? 0,
    unmarked: parcial.unmarked ?? 0,
    complete: parcial.complete,
    concluded,
    inconsistent,
    children: [],
    events: [],
  };
}

test("a chamada só fica encerrada quando está completa e fechada", () => {
  const aberta = chamada({ closed: false, complete: true, present: 4 });
  const pendente = chamada({ closed: false, complete: false, unmarked: 2, present: 1, absent: 1 });
  const encerrada = chamada({ closed: true, complete: true, present: 3, absent: 1 });
  const inconsistente = chamada({ closed: true, complete: false, present: 3, unmarked: 1 });

  expect(chamadaConcluida(aberta)).toBe(false);
  expect(chamadaConcluida(encerrada)).toBe(true);
  expect(chamadaInconsistente(inconsistente)).toBe(true);
  expect(situacaoChamada(aberta)).toBe("pronta");
  expect(situacaoChamada(pendente)).toBe("pendente");
  expect(situacaoChamada(encerrada)).toBe("encerrada");
  expect(situacaoChamada(inconsistente)).toBe("inconsistente");

  const vazia = chamada({ closed: false, complete: true });
  expect(situacaoChamada(vazia)).toBe("vazia");
  expect(resumirChamadas([aberta, pendente, encerrada, inconsistente, vazia])).toEqual({
    encerradas: 1,
    pendentes: 3,
    inconsistentes: 1,
    presentes: 11,
    ausentes: 2,
    semMarcacao: 3,
  });
});

test("o dia oficial libera registro e a consulta fora da lista continua visível", () => {
  expect(diaPermiteRegistro(["2027-01-16", "2027-01-18"], "2027-01-16")).toBe(true);
  expect(diaPermiteRegistro(["2027-01-12", "2027-01-16"], "2027-01-12")).toBe(false);
  expect(diaPermiteRegistro(["2027-01-16"], "2027-01-17")).toBe(false);
  expect(opcoesDiaChamada(["2027-01-12", "2027-01-17", "2027-01-16"], "2027-01-16").map((item) => item.valor)).toEqual(["2027-01-16", "2027-01-17"]);
  expect(opcoesDiaChamada(["2027-01-16"], "2027-01-17")[0]).toMatchObject({ valor: "2027-01-17", rotulo: "17/01/2027 · consulta" });
});

test("cada perfil acompanha só o próprio recorte", () => {
  expect(podeAcompanharCriancas(legacyGrants("COORDINATION"))).toBe(true);
  expect(podeAcompanharCriancas(legacyGrants("CLASS_COORDINATOR"))).toBe(true);
  expect(podeAcompanharCriancas(legacyGrants("KITCHEN"))).toBe(false);
  expect(podeAcompanharCriancas(legacyGrants("MONITOR"))).toBe(false);
  expect(podeAcompanharEquipe(legacyGrants("KITCHEN"))).toBe(true);
  expect(podeAcompanharEquipe(legacyGrants("MONITOR"))).toBe(false);
  expect(podeRegistrarVisitantes(legacyGrants("COORDINATION"))).toBe(true);
  expect(podeRegistrarVisitantes(legacyGrants("CLASS_COORDINATOR"))).toBe(false);
  const dias = ["2027-01-16"];
  expect(podeMarcarChamada(legacyGrants("CLASS_COORDINATOR"), false, dias, "2027-01-16")).toBe(true);
  expect(podeMarcarChamada([{ permission: "attendance:read", scope: "own", classroomIds: [], teamIds: [] }], false, dias, "2027-01-16")).toBe(false);
  expect(podeEncerrarChamada(legacyGrants("CLASS_COORDINATOR"), false, dias, "2027-01-16")).toBe(true);
  expect(podeReabrirChamada([{ permission: "attendance:write", scope: "own", classroomIds: [], teamIds: [] }], false, dias, "2027-01-16")).toBe(false);
  expect(podeMarcarEquipe(legacyGrants("KITCHEN"), false, dias, "2027-01-16")).toBe(true);
  expect(podeMarcarEquipe(legacyGrants("KITCHEN"), true, dias, "2027-01-16")).toBe(false);
  expect(semTurmaVinculada("CLASS_COORDINATOR", null)).toBe(true);
  expect(semTurmaVinculada("CLASS_COORDINATOR", "sala")).toBe(false);
  expect(semTurmaVinculada("COORDINATION", null)).toBe(false);
});

test("a equipe agrupa pelo vínculo e conta só as marcações recebidas", () => {
  const pessoas: PessoaEquipe[] = [
    { volunteerId: "1", name: "Ana", role: "KITCHEN", team: "Cozinha", classroom: null, status: "PRESENT" },
    { volunteerId: "2", name: "Bia", role: "MONITOR", team: "Cozinha", classroom: null, status: "ABSENT" },
    { volunteerId: "3", name: "Caio", role: "CLASS_COORDINATOR", team: null, classroom: "6 anos", status: null },
  ];
  expect(resumirEquipe(pessoas)).toEqual({ presentes: 1, ausentes: 1, semMarcacao: 1 });
  expect(resumirEquipe([
    ...pessoas,
    { volunteerId: "1", name: "Ana", role: "SUPPORT", team: null, classroom: "10 anos", status: "PRESENT" },
  ])).toEqual({ presentes: 1, ausentes: 1, semMarcacao: 1 });
  expect(gruposEquipe(pessoas).map((grupo) => [grupo.nome, grupo.pessoas.length])).toEqual([["Cozinha", 2], ["Turma 6 anos", 1]]);
});
