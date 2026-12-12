import { requisitar } from "@/services/api";
import type { ListaDiario, RascunhoRelato, RelatoDetalhe } from "./diario.types";

export function listarDiario(edicaoId: string, turmaId: string, dia: string) {
  return requisitar<ListaDiario>(`/editions/${edicaoId}/classrooms/${turmaId}/diary?date=${dia}`);
}

export function obterRelato(edicaoId: string, turmaId: string, relatoId: string) {
  return requisitar<RelatoDetalhe>(`/editions/${edicaoId}/classrooms/${turmaId}/diary/${relatoId}`);
}

export function criarRelato(edicaoId: string, turmaId: string, dia: string, relato: RascunhoRelato) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/classrooms/${turmaId}/diary`, {
    method: "POST",
    body: { date: dia, ...relato },
  });
}

export function alterarRelato(edicaoId: string, turmaId: string, relatoId: string, relato: RascunhoRelato) {
  return requisitar(`/editions/${edicaoId}/classrooms/${turmaId}/diary/${relatoId}`, { method: "PATCH", body: relato });
}

export function retirarRelato(edicaoId: string, turmaId: string, relatoId: string) {
  return requisitar(`/editions/${edicaoId}/classrooms/${turmaId}/diary/${relatoId}/withdraw`, { method: "POST", body: {} });
}

export function excluirRelato(edicaoId: string, turmaId: string, relatoId: string) {
  return requisitar(`/editions/${edicaoId}/classrooms/${turmaId}/diary/${relatoId}`, { method: "DELETE" });
}
