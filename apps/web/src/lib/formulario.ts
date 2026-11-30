import type { FormEvent } from "react";
import { mensagemDeErro } from "@/lib/erros";

const emAndamento = new WeakSet<EventTarget>();

export async function enviarFormulario(
  evento: FormEvent,
  acao: () => Promise<void>,
  definirErro: (valor: string) => void,
  definirAviso: (valor: string) => void,
  sucesso: string,
  definirCarregando?: (valor: boolean) => void,
) {
  evento.preventDefault();
  const origem = evento.currentTarget;
  if (origem && emAndamento.has(origem)) return;
  if (origem) emAndamento.add(origem);
  definirErro("");
  definirAviso("");
  definirCarregando?.(true);
  try {
    await acao();
    definirAviso(sucesso);
  } catch (motivo) {
    definirErro(mensagemDeErro(motivo));
  } finally {
    if (origem) emAndamento.delete(origem);
    definirCarregando?.(false);
  }
}
