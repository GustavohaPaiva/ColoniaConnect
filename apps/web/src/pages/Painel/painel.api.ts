import { requisitar } from "@/services/api";

export function obterResumo(edicaoId: string) {
  return requisitar<Record<string, unknown>>(`/editions/${edicaoId}/summary`);
}

export function criarEstrutura(edicaoId: string) {
  return requisitar(`/editions/${edicaoId}/structure`, { method: "POST", body: {} });
}

export function atualizarReferencia(edicaoId: string, ageReferenceDate: string) {
  return requisitar<{ warning: string | null }>(`/editions/${edicaoId}`, { method: "PATCH", body: { ageReferenceDate } });
}

export function ativarEdicao(edicaoId: string) {
  return requisitar(`/editions/${edicaoId}`, { method: "PATCH", body: { activate: true } });
}

export function preverEncerramento(edicaoId: string) {
  return requisitar<{ warnings: string[] }>(`/editions/${edicaoId}/close-preview`);
}

export function encerrarEdicao(edicaoId: string, justification: string) {
  return requisitar(`/editions/${edicaoId}/close`, { method: "POST", body: { justification } });
}
