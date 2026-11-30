export function legendaTurmas(total: number, restrita: boolean) {
  if (restrita) return total === 1 ? "Turma sob sua coordenação" : "Turmas sob sua coordenação";
  return total === 1 ? "Turma nesta edição" : "Turmas nesta edição";
}

export function rotuloEdicao(nome: string, ano: number) {
  const texto = nome.trim();
  return texto.endsWith(String(ano)) ? texto : `${texto} ${ano}`;
}

export function rotuloFaixa(idadeMinima: number | null, idadeMaxima: number | null) {
  if (idadeMinima == null || idadeMaxima == null) return null;
  if (!Number.isInteger(idadeMinima) || !Number.isInteger(idadeMaxima)) return null;
  return idadeMinima === idadeMaxima ? `${idadeMinima} anos` : `${idadeMinima} a ${idadeMaxima} anos`;
}

export function faixaDaTurma(nome: string, idadeMinima: number | null, idadeMaxima: number | null) {
  const faixa = rotuloFaixa(idadeMinima, idadeMaxima);
  if (!faixa || idadeMinima == null || idadeMaxima == null) return null;
  const normalizado = nome.trim().toLocaleLowerCase("pt-BR");
  if (faixa.toLocaleLowerCase("pt-BR") === normalizado) return null;
  if (normalizado.includes(String(idadeMinima)) && normalizado.includes(String(idadeMaxima))) return null;
  return faixa;
}

export function ocupacaoTurma(confirmadas: number, reservadas: number, capacidade: number) {
  const usadas = Number(confirmadas) + Number(reservadas);
  const limite = Number(capacidade);
  if (!Number.isFinite(limite) || limite <= 0 || !Number.isFinite(usadas) || usadas <= 0) return 0;
  return Math.min(100, (usadas / limite) * 100);
}

export function vagasDisponiveis(confirmadas: number, reservadas: number, capacidade: number) {
  const usadas = Number(confirmadas) + Number(reservadas);
  const limite = Number(capacidade);
  if (!Number.isFinite(limite) || limite <= 0 || !Number.isFinite(usadas) || usadas < 0) return 0;
  return Math.max(0, limite - usadas);
}

export function filtrarCriancasTurma<T extends { fullName: string; status: string }>(criancas: T[], busca: string, situacao: string) {
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  return criancas.filter((crianca) => {
    const nomeOk = !termo || crianca.fullName.toLocaleLowerCase("pt-BR").includes(termo);
    return nomeOk && (!situacao || crianca.status === situacao);
  });
}
