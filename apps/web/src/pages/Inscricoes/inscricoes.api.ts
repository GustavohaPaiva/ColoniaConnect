import type { EnrollmentPage } from "@colonia/shared";
import { requisitar } from "@/services/api";

export function listarTurmasInscricao(edicaoId: string) {
  return requisitar<Array<Record<string, number | string>>>(`/editions/${edicaoId}/classrooms`);
}

export function listarInscricoes(edicaoId: string) {
  return requisitar<EnrollmentPage>(`/editions/${edicaoId}/enrollments`);
}

export function executarAcaoInscricao(edicaoId: string, id: string, acao: string) {
  return requisitar(`/editions/${edicaoId}/enrollments/${id}/${acao}`, { method: "POST", body: {} });
}
