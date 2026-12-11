import { caminhoInterno } from "../../lib/caminho";

const caminhoEdicao = /^\/edicoes\/([^/]+)$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function lerTrecho(valor: string) {
  try { return decodeURIComponent(valor); } catch { return valor; }
}

export function identificadorValido(valor: string) {
  return uuid.test(valor);
}

export function lerEnderecoEdicao(caminho: string, consulta: string, base?: string) {
  const edicaoFichaId = lerTrecho(caminhoInterno(caminho, base).match(caminhoEdicao)?.[1] ?? "");
  const edicaoId = new URLSearchParams(consulta.startsWith("?") ? consulta.slice(1) : consulta).get("edicao") ?? "";
  return { edicaoFichaId, edicaoId };
}

export function enderecoEdicao(edicaoFichaId: string, edicaoId: string) {
  const parametros = new URLSearchParams();
  if (edicaoId) parametros.set("edicao", edicaoId);
  const consulta = parametros.toString();
  return `/edicoes/${edicaoFichaId}${consulta ? `?${consulta}` : ""}`;
}
