/** Autoria do relato. `modera` vem de diary:moderate; sem ela, só o autor altera ou exclui. */
export function podeAlterarRelato(modera: boolean, autorId: string, atorId: string, retirado: boolean) {
  if (retirado) return false;
  return podeExcluirRelato(modera, autorId, atorId);
}

export function podeExcluirRelato(modera: boolean, autorId: string, atorId: string) {
  return modera || autorId === atorId;
}
