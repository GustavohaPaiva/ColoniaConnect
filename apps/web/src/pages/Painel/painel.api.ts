import { requisitar } from "@/services/api";
import type { AtividadeFormulario, ProgramacaoDia } from "./painel.types";

export function obterCronograma(edicaoId: string, dia: string) {
  return requisitar<ProgramacaoDia>(`/editions/${edicaoId}/activities?date=${dia}`);
}

export function criarAtividade(edicaoId: string, atividade: AtividadeFormulario) {
  return requisitar(`/editions/${edicaoId}/activities`, { method: "POST", body: corpoAtividade(atividade, true) });
}

export function atualizarAtividade(edicaoId: string, atividadeId: string, atividade: AtividadeFormulario) {
  return requisitar(`/editions/${edicaoId}/activities/${atividadeId}`, { method: "PATCH", body: corpoAtividade(atividade, false) });
}

export function excluirAtividade(edicaoId: string, atividadeId: string) {
  return requisitar(`/editions/${edicaoId}/activities/${atividadeId}`, { method: "DELETE" });
}

function corpoAtividade(atividade: AtividadeFormulario, incluirPublico: boolean) {
  return {
    title: atividade.title,
    date: atividade.date,
    startTime: atividade.startTime,
    endTime: atividade.endTime || null,
    notes: atividade.notes.trim() || null,
    ...(incluirPublico ? { wholeEdition: true } : {}),
  };
}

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
