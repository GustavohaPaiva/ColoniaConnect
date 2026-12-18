export type FiltroSituacao = "ativas" | "inativas" | "todas";

export const filtrosSituacao = [
  { id: "ativas", rotulo: "Ativas" },
  { id: "inativas", rotulo: "Inativas" },
  { id: "todas", rotulo: "Todas" },
] as const satisfies ReadonlyArray<{ id: FiltroSituacao; rotulo: string }>;

export function filtrarPorSituacao<T extends { active: boolean }>(itens: readonly T[], filtro: FiltroSituacao) {
  if (filtro === "todas") return [...itens];
  const ativa = filtro === "ativas";
  return itens.filter((item) => item.active === ativa);
}

export function rotuloMembros(total: number) {
  if (total === 0) return "Nenhum membro ativo";
  if (total === 1) return "1 membro ativo";
  return `${total} membros ativos`;
}

export function rotuloOcupacao(ocupadas: number, capacidade: number) {
  return `${ocupadas} de ${capacidade}`;
}

export function rotuloVoluntarios(total: number) {
  if (total === 0) return "Nenhum voluntário";
  if (total === 1) return "1 voluntário";
  return `${total} voluntários`;
}

export function rotuloCoordenacao(nome: string | null | undefined) {
  return nome?.trim() ? nome : "Sem coordenador";
}

export function textoVazioTurmas(total: number, filtro: FiltroSituacao) {
  if (total === 0) return "Esta edição ainda não tem turmas. Cadastre a primeira turma para definir a faixa etária e a capacidade.";
  if (filtro === "inativas") return "Nenhuma turma inativa.";
  if (filtro === "ativas") return "Nenhuma turma ativa.";
  return "Nenhuma turma nesta edição.";
}

export function textoVazioEquipes(total: number, filtro: FiltroSituacao) {
  if (total === 0) return "Esta edição ainda não tem equipes. Cadastre a primeira equipe pelo nome.";
  if (filtro === "inativas") return "Nenhuma equipe inativa.";
  if (filtro === "ativas") return "Nenhuma equipe ativa.";
  return "Nenhuma equipe nesta edição.";
}
