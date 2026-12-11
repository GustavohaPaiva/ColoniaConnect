import { caminhoInterno } from "../../lib/caminho";

const caminhoFicha = /^\/voluntarios\/([^/]+)$/;

export function identificadorValido(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

function lerTrecho(valor: string) {
  try { return decodeURIComponent(valor); } catch { return valor; }
}

export function lerEnderecoFicha(caminho: string, consulta: string, base?: string) {
  const voluntarioId = lerTrecho(caminhoInterno(caminho, base).match(caminhoFicha)?.[1] ?? "");
  const edicaoId = new URLSearchParams(consulta.startsWith("?") ? consulta.slice(1) : consulta).get("edicao") ?? "";
  return { voluntarioId, edicaoId };
}

export function enderecoFicha(voluntarioId: string, edicaoId: string) {
  const parametros = new URLSearchParams();
  if (edicaoId) parametros.set("edicao", edicaoId);
  const consulta = parametros.toString();
  return `/voluntarios/${voluntarioId}${consulta ? `?${consulta}` : ""}`;
}
