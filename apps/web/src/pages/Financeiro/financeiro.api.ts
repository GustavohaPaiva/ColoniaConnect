import { requisitar } from "@/services/api";
import type { Caixa, CompraRealizada, LancamentoCaixa } from "./financeiro.types";

export function obterCaixa(edicaoId: string) {
  return requisitar<Caixa>(`/editions/${edicaoId}/ledger`);
}

export function listarCompras(edicaoId: string) {
  return requisitar<Array<Record<string, string | boolean>>>(`/editions/${edicaoId}/purchases`);
}

export function lancarMovimento(edicaoId: string, corpo: LancamentoCaixa) {
  return requisitar(`/editions/${edicaoId}/ledger`, { method: "POST", body: corpo });
}

export function estornarLancamento(edicaoId: string, lancamentoId: string | null) {
  return requisitar(`/editions/${edicaoId}/ledger/${lancamentoId}/reverse`, { method: "POST", body: {} });
}

export function registrarCompra(edicaoId: string, corpo: CompraRealizada, chave: string) {
  return requisitar(`/editions/${edicaoId}/purchases`, { method: "POST", body: corpo, headers: { "idempotency-key": chave } });
}
