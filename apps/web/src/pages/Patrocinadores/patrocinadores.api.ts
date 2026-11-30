import { requisitar } from "@/services/api";

export type PatrocinadorCadastro = { name: string; contact: string; promisedSupport: string; delivery: string; counterpart: string };

export function listarPatrocinadores(edicaoId: string) {
  return requisitar<Array<Record<string, string>>>(`/editions/${edicaoId}/sponsors`);
}

export function salvarPatrocinador(edicaoId: string, corpo: PatrocinadorCadastro) {
  return requisitar(`/editions/${edicaoId}/sponsors`, { method: "POST", body: corpo });
}

export function lancarRecebimento(edicaoId: string, patrocinadorId: string, corpo: { amount: string; occurredOn: string; description: string }) {
  return requisitar(`/editions/${edicaoId}/sponsors/${patrocinadorId}/receipts`, { method: "POST", body: corpo });
}
