import {
  nomeCombina,
  participationFunctionLabels,
  type DistributionPerson,
  type ParticipationFunction,
} from "@colonia/shared";

export type FiltroMembros = "todos" | "selecionados" | "nao-distribuidos";

export type RascunhoMembro = {
  volunteerId: string;
  participationFunction: ParticipationFunction;
};

export type ResumoMembros = {
  inclusoes: string[];
  alteracoes: string[];
  remocoes: string[];
};

export function rascunhoDosMembros(
  membros: ReadonlyArray<{ volunteerId: string; participationFunction: ParticipationFunction }>,
) {
  return new Map(membros.map((item) => [item.volunteerId, item.participationFunction]));
}

export function rascunhoMudou(
  atual: ReadonlyMap<string, ParticipationFunction>,
  inicial: ReadonlyMap<string, ParticipationFunction>,
) {
  if (atual.size !== inicial.size) return true;
  for (const [id, funcao] of atual) {
    if (inicial.get(id) !== funcao) return true;
  }
  return false;
}

export function pessoaDistribuida(pessoa: DistributionPerson) {
  return pessoa.participations.some((item) => item.active);
}

export function filtrarPessoasMembros(
  pessoas: readonly DistributionPerson[],
  busca: string,
  filtro: FiltroMembros,
  selecionados: ReadonlyMap<string, ParticipationFunction>,
) {
  return pessoas.filter((pessoa) => {
    if (!nomeCombina(pessoa.fullName, busca)) return false;
    if (filtro === "selecionados") return selecionados.has(pessoa.volunteerId);
    if (filtro === "nao-distribuidos") return !pessoaDistribuida(pessoa);
    return true;
  });
}

export function resumoDoRascunho(
  pessoas: readonly DistributionPerson[],
  inicial: ReadonlyMap<string, ParticipationFunction>,
  atual: ReadonlyMap<string, ParticipationFunction>,
): ResumoMembros {
  const nome = (id: string) => pessoas.find((pessoa) => pessoa.volunteerId === id)?.fullName ?? "Pessoa";
  const inclusoes: string[] = [];
  const alteracoes: string[] = [];
  const remocoes: string[] = [];
  for (const [id, funcao] of atual) {
    const anterior = inicial.get(id);
    if (!anterior) inclusoes.push(`${nome(id)} · ${participationFunctionLabels[funcao]}`);
    else if (anterior !== funcao) {
      alteracoes.push(`${nome(id)} · ${participationFunctionLabels[anterior]} → ${participationFunctionLabels[funcao]}`);
    }
  }
  for (const id of inicial.keys()) {
    if (!atual.has(id)) remocoes.push(nome(id));
  }
  return { inclusoes, alteracoes, remocoes };
}

export function coordenadorDoRascunho(
  pessoas: readonly DistributionPerson[],
  rascunho: ReadonlyMap<string, ParticipationFunction>,
) {
  for (const [volunteerId, funcao] of rascunho) {
    if (funcao !== "COORDINATOR") continue;
    const pessoa = pessoas.find((item) => item.volunteerId === volunteerId);
    return { volunteerId, fullName: pessoa?.fullName ?? "Coordenador" };
  }
  return null;
}
