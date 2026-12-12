export function podeAlterarRelato(papel: string, autorId: string, atorId: string, retirado: boolean) {
  if (retirado) return false;
  return podeExcluirRelato(papel, autorId, atorId);
}

export function podeExcluirRelato(papel: string, autorId: string, atorId: string) {
  if (papel === "COORDINATION") return true;
  return papel === "CLASS_COORDINATOR" && autorId === atorId;
}
