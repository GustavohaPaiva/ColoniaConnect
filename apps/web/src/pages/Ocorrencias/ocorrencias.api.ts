import { requisitar } from "@/services/api";

export function listarOcorrencias(edicaoId: string) {
  return requisitar<Array<Record<string, unknown>>>(`/editions/${edicaoId}/occurrences`);
}

export function registrarOcorrencia(edicaoId: string, corpo: { enrollmentId: string; type: string; level: string; alertCoordination: boolean; description: string }) {
  return requisitar(`/editions/${edicaoId}/occurrences`, { method: "POST", body: corpo });
}
