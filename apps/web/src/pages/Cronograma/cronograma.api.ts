import { requisitar } from "@/services/api";
import type { NovaAtividade, ProgramacaoDia, TurmaCronograma } from "./cronograma.types";

export function obterProgramacao(edicaoId: string, dia: string) {
  return requisitar<ProgramacaoDia>(`/editions/${edicaoId}/activities?date=${dia}`);
}

export function listarTurmasCronograma(edicaoId: string) {
  return requisitar<TurmaCronograma[]>(`/editions/${edicaoId}/classrooms`);
}

export function lancarAtividade(edicaoId: string, corpo: NovaAtividade) {
  return requisitar(`/editions/${edicaoId}/activities`, { method: "POST", body: corpo });
}
