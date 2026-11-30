import { baixar } from "@/services/api";

export function baixarRelatorio(edicaoId: string, tipo: string, formato: "csv" | "pdf", dia: string, turmaId: string | null) {
  const turma = turmaId ? `&classroomId=${turmaId}` : "";
  return baixar(`/editions/${edicaoId}/reports/${tipo}?format=${formato}&date=${dia}${turma}`, `${tipo}.${formato}`);
}
