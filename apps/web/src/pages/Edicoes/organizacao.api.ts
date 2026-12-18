import { requisitar } from "@/services/api";
import type { CorpoTurma, Organizacao } from "./organizacao.types";

export function obterOrganizacao(edicaoId: string) {
  return requisitar<Organizacao>(`/editions/${edicaoId}/organization`);
}

export function criarTurma(edicaoId: string, corpo: CorpoTurma) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/classrooms`, { method: "POST", body: corpo });
}

export function atualizarTurma(edicaoId: string, turmaId: string, corpo: CorpoTurma) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/classrooms/${turmaId}`, { method: "PATCH", body: corpo });
}

export function alterarSituacaoTurma(edicaoId: string, turmaId: string, active: boolean) {
  return requisitar<{ id: string; active: boolean }>(`/editions/${edicaoId}/classrooms/${turmaId}/activation`, { method: "POST", body: { active } });
}

export function excluirTurma(edicaoId: string, turmaId: string) {
  return requisitar<void>(`/editions/${edicaoId}/classrooms/${turmaId}`, { method: "DELETE" });
}

export function criarEquipe(edicaoId: string, name: string) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/teams`, { method: "POST", body: { name } });
}

export function atualizarEquipe(edicaoId: string, equipeId: string, name: string) {
  return requisitar<{ id: string }>(`/editions/${edicaoId}/teams/${equipeId}`, { method: "PATCH", body: { name } });
}

export function alterarSituacaoEquipe(edicaoId: string, equipeId: string, active: boolean) {
  return requisitar<{ id: string; active: boolean }>(`/editions/${edicaoId}/teams/${equipeId}/activation`, { method: "POST", body: { active } });
}

export function excluirEquipe(edicaoId: string, equipeId: string) {
  return requisitar<void>(`/editions/${edicaoId}/teams/${equipeId}`, { method: "DELETE" });
}
