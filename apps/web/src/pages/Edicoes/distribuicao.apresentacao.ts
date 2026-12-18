import { participationFunctionLabels, participationFunctions, type DistributionPerson, type ParticipationFunction } from "@colonia/shared";
import { nomeCombina } from "@colonia/shared";

export type FiltrosDistribuicao = {
  nome: string;
  classroomId: string;
  teamId: string;
  funcao: "" | ParticipationFunction;
  distribuidos: boolean;
  naoDistribuidos: boolean;
  multiplas: boolean;
};

export type OrdemDistribuicao = "az" | "za";

export const filtrosDistribuicaoIniciais: FiltrosDistribuicao = {
  nome: "",
  classroomId: "",
  teamId: "",
  funcao: "",
  distribuidos: false,
  naoDistribuidos: false,
  multiplas: false,
};

export const opcoesFuncao = participationFunctions.map((id) => ({ id, rotulo: participationFunctionLabels[id] }));

export function pessoaPassaFiltro(pessoa: DistributionPerson, filtros: FiltrosDistribuicao) {
  if (!nomeCombina(pessoa.fullName, filtros.nome)) return false;
  const ativas = pessoa.participations.filter((item) => item.active);
  if (filtros.distribuidos && ativas.length === 0) return false;
  if (filtros.naoDistribuidos && ativas.length > 0) return false;
  if (filtros.multiplas && ativas.length < 2) return false;
  const candidatas = pessoa.participations.filter((item) => !filtros.funcao || item.participationFunction === filtros.funcao);
  if (filtros.funcao && candidatas.length === 0) return false;
  if (filtros.classroomId && !candidatas.some((item) => item.destination.kind === "classroom" && item.destination.id === filtros.classroomId)) return false;
  if (filtros.teamId && !candidatas.some((item) => item.destination.kind === "team" && item.destination.id === filtros.teamId)) return false;
  return true;
}

export function ordenarPessoas(pessoas: readonly DistributionPerson[], ordem: OrdemDistribuicao) {
  const fator = ordem === "za" ? -1 : 1;
  return [...pessoas].sort((esquerda, direita) => fator * esquerda.fullName.localeCompare(direita.fullName, "pt-BR") || esquerda.volunteerId.localeCompare(direita.volunteerId));
}

export function aplicarFiltros(pessoas: readonly DistributionPerson[], filtros: FiltrosDistribuicao, ordem: OrdemDistribuicao) {
  return ordenarPessoas(pessoas.filter((pessoa) => pessoaPassaFiltro(pessoa, filtros)), ordem);
}

export function coordenadorAtivoNoDestino(pessoas: readonly DistributionPerson[], destino: { kind: "classroom" | "team"; id: string } | null) {
  if (!destino) return null;
  for (const pessoa of pessoas) {
    const participacao = pessoa.participations.find((item) => item.active
      && item.participationFunction === "COORDINATOR"
      && item.destination.kind === destino.kind
      && item.destination.id === destino.id);
    if (participacao) return { volunteerId: pessoa.volunteerId, fullName: pessoa.fullName, participationId: participacao.id };
  }
  return null;
}

export function jaParticipaAtivo(pessoa: DistributionPerson, destino: { kind: "classroom" | "team"; id: string } | null) {
  if (!destino) return false;
  return pessoa.participations.some((item) => item.active && item.destination.kind === destino.kind && item.destination.id === destino.id);
}

export function rotuloIndicador(rotulo: string, total: number) {
  return `${total} ${rotulo}`;
}
