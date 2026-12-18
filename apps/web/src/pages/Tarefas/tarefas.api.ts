import { requisitar } from "@/services/api";

export type DestinosTarefa = {
  classrooms: Array<{ id: string; name: string }>;
  teams: Array<{ id: string; name: string }>;
  people: Array<{ volunteerId: string; name: string; classroomIds: string[]; teamIds: string[] }>;
};

export function listarTarefas(edicaoId: string) {
  return requisitar<Array<Record<string, unknown>>>(`/editions/${edicaoId}/tasks`);
}

export function listarDestinosTarefa(edicaoId: string) {
  return requisitar<DestinosTarefa>(`/editions/${edicaoId}/task-destinations`);
}

export function aprovarTarefa(edicaoId: string, tarefaId: unknown) {
  return requisitar(`/editions/${edicaoId}/tasks/${tarefaId}/approve`, { method: "POST", body: {} });
}

export function concluirTarefa(edicaoId: string, tarefaId: unknown) {
  return requisitar(`/editions/${edicaoId}/tasks/${tarefaId}/complete`, { method: "POST", body: {} });
}

export function criarTarefa(edicaoId: string, corpo: { title: string; details: string; targetTeamId: string | null; targetClassroomId: string | null; assigneeVolunteerId: string | null }) {
  return requisitar(`/editions/${edicaoId}/tasks`, { method: "POST", body: corpo });
}
