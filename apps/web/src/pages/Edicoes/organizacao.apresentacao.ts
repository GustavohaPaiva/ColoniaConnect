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

export function textoVazioTurmas(total: number) {
  if (total === 0) return "Esta edição ainda não tem turmas. Cadastre a primeira turma para definir a faixa etária e a capacidade.";
  return "Nenhuma turma nesta edição.";
}

export function textoVazioEquipes(total: number) {
  if (total === 0) return "Esta edição ainda não tem equipes. Cadastre a primeira equipe pelo nome.";
  return "Nenhuma equipe nesta edição.";
}
