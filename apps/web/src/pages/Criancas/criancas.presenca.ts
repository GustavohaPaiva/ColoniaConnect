export function quantidadePresencas(valor: unknown) {
  if (typeof valor === "number" && Number.isFinite(valor)) return Math.max(0, valor);
  if (!Array.isArray(valor)) return 0;
  return valor.filter((item) => {
    if (!item || typeof item !== "object" || !("status" in item)) return false;
    return item.status === "PRESENT";
  }).length;
}
