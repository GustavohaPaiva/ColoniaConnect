import { caminhoInterno } from "../../lib/caminho";

const caminhoTurma = /^\/turmas\/([^/]+)$/;

function lerTrecho(valor: string) {
  try { return decodeURIComponent(valor); } catch { return valor; }
}

export function lerEnderecoTurma(caminho: string, consulta: string, base?: string) {
  const turmaId = lerTrecho(caminhoInterno(caminho, base).match(caminhoTurma)?.[1] ?? "");
  const edicaoId = new URLSearchParams(consulta.startsWith("?") ? consulta.slice(1) : consulta).get("edicao") ?? "";
  return { turmaId, edicaoId };
}

export function enderecoTurma(turmaId: string, edicaoId: string) {
  const parametros = new URLSearchParams();
  if (edicaoId) parametros.set("edicao", edicaoId);
  const consulta = parametros.toString();
  return `/turmas/${turmaId}${consulta ? `?${consulta}` : ""}`;
}
