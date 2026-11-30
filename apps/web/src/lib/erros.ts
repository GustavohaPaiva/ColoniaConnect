import { ErroApi } from "@/services/api";

export function mensagemDeErro(erro: unknown) {
  return erro instanceof ErroApi || erro instanceof Error ? erro.message : "Não foi possível concluir a solicitação.";
}
