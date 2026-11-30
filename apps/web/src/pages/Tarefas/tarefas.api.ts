import { requisitar } from "@/services/api";

export type OpcaoEquipe = { id: string; name: string };

export function listarTarefas(edicaoId: string) {
  return requisitar<Array<Record<string, unknown>>>(`/editions/${edicaoId}/tasks`);
}

export function listarEquipesTarefa(edicaoId: string) {
  return requisitar<OpcaoEquipe[]>(`/editions/${edicaoId}/teams`);
}

export function aprovarTarefa(edicaoId: string, tarefaId: unknown) {
  return requisitar(`/editions/${edicaoId}/tasks/${tarefaId}/approve`, { method: "POST", body: {} });
}

export function concluirTarefa(edicaoId: string, tarefaId: unknown) {
  return requisitar(`/editions/${edicaoId}/tasks/${tarefaId}/complete`, { method: "POST", body: {} });
}

export function criarTarefa(edicaoId: string, corpo: { title: string; details: string; targetTeamId: string | null; targetClassroomId: string | null }) {
  return requisitar(`/editions/${edicaoId}/tasks`, { method: "POST", body: corpo });
}
