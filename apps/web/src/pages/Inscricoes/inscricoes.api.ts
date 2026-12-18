import type { EnrollmentPage } from "@colonia/shared";
import { requisitar } from "@/services/api";
import type { DetalheTurma, TurmaInscricao } from "./inscricoes.types";

export function listarTurmasInscricao(edicaoId: string) {
  return requisitar<TurmaInscricao[]>(`/editions/${edicaoId}/classrooms?status=all`);
}

export function obterTurma(edicaoId: string, turmaId: string) {
  return requisitar<DetalheTurma>(`/editions/${edicaoId}/classrooms/${turmaId}`);
}

export function listarInscricoes(edicaoId: string) {
  return requisitar<EnrollmentPage>(`/editions/${edicaoId}/enrollments`);
}

export function executarAcaoInscricao(edicaoId: string, id: string, acao: string) {
  return requisitar(`/editions/${edicaoId}/enrollments/${id}/${acao}`, { method: "POST", body: {} });
}
