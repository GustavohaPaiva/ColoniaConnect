import { caminhoInterno } from "../../lib/caminho";

const caminhoFicha = /^\/criancas\/([^/]+)$/;

export function identificadorValido(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

function lerTrecho(valor: string) {
  try { return decodeURIComponent(valor); } catch { return valor; }
}

export function lerEnderecoFicha(caminho: string, consulta: string, base?: string) {
  const criancaId = lerTrecho(caminhoInterno(caminho, base).match(caminhoFicha)?.[1] ?? "");
  const edicaoId = new URLSearchParams(consulta.startsWith("?") ? consulta.slice(1) : consulta).get("edicao") ?? "";
  return { criancaId, edicaoId };
}

export function enderecoFicha(criancaId: string, edicaoId: string) {
  const parametros = new URLSearchParams();
  if (edicaoId) parametros.set("edicao", edicaoId);
  const consulta = parametros.toString();
  return `/criancas/${criancaId}${consulta ? `?${consulta}` : ""}`;
}
