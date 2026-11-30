export function normalizarBusca(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function filtrarPorRotulo<T extends { rotulo: string }>(opcoes: T[], consulta: string) {
  const normalizada = normalizarBusca(consulta);
  if (!normalizada) return opcoes;
  return opcoes.filter((opcao) => normalizarBusca(opcao.rotulo).includes(normalizada));
}
