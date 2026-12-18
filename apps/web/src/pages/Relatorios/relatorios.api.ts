import { baixar, requisitar } from "@/services/api";

export function listarTurmasRelatorio(edicaoId: string) {
  return requisitar<Array<{ id: string; name: string }>>(`/editions/${edicaoId}/classrooms`);
}

export function baixarRelatorio(edicaoId: string, tipo: string, formato: "csv" | "pdf", dia: string, turmaId: string | null) {
  const turma = turmaId ? `&classroomId=${turmaId}` : "";
  return baixar(`/editions/${edicaoId}/reports/${tipo}?format=${formato}&date=${dia}${turma}`, `${tipo}.${formato}`);
}
