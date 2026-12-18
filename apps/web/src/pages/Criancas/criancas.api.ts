import type { ChildRegistryPage } from "@colonia/shared";
import { requisitar } from "@/services/api";
import type { CorrespondenciaCrianca, CriancaCriada, CriancaDetalhe, CriancaResumo, CuidadosCrianca, FiltrosCriancas, InscricaoCrianca, PreviaCrianca, TermoRestricao, TurmaCrianca } from "./criancas.types";

export function listarCriancas(edicaoId: string) {
  return requisitar<CriancaResumo[]>(`/editions/${edicaoId}/children`);
}

export function listarCadastro(edicaoId: string, consulta: { q?: string; cursor?: string } & FiltrosCriancas) {
  const parametros = new URLSearchParams();
  if (consulta.q) parametros.set("q", consulta.q);
  if (consulta.status) parametros.set("status", consulta.status);
  if (consulta.ageMin) parametros.set("ageMin", consulta.ageMin);
  if (consulta.ageMax) parametros.set("ageMax", consulta.ageMax);
  if (consulta.ageGroup) parametros.set("ageGroup", consulta.ageGroup);
  if (consulta.classroomId) parametros.set("classroomId", consulta.classroomId);
  if (consulta.history) parametros.set("history", consulta.history);
  if (consulta.sort) parametros.set("sort", consulta.sort);
  parametros.set("limit", "25");
  if (consulta.cursor) parametros.set("cursor", consulta.cursor);
  return requisitar<ChildRegistryPage>(`/editions/${edicaoId}/children/registry?${parametros.toString()}`);
}

export function listarTurmasCriancas(edicaoId: string) {
  return requisitar<TurmaCrianca[]>(`/editions/${edicaoId}/classrooms?status=all`);
}

export function confirmarMatricula(edicaoId: string, criancaId: string) {
  return requisitar<void>(`/editions/${edicaoId}/children/${criancaId}/confirmation`, { method: "POST", body: {} });
}

export function excluirCrianca(edicaoId: string, criancaId: string) {
  return requisitar<void>(`/editions/${edicaoId}/children/${criancaId}`, { method: "DELETE" });
}

export function listarTermosRestricao(edicaoId: string) {
  return requisitar<TermoRestricao[]>(`/editions/${edicaoId}/restriction-terms`);
}

export function obterCrianca(edicaoId: string, criancaId: string) {
  return requisitar<CriancaDetalhe>(`/editions/${edicaoId}/children/${criancaId}`);
}

export function inscreverCrianca(edicaoId: string, corpo: InscricaoCrianca) {
  return requisitar<CriancaCriada>(`/editions/${edicaoId}/children`, { method: "POST", body: corpo });
}

export function conferirDuplicidade(edicaoId: string, corpo: PreviaCrianca) {
  return requisitar<{ matches: CorrespondenciaCrianca[] }>(`/editions/${edicaoId}/children/preview`, { method: "POST", body: corpo });
}

export function salvarCuidados(edicaoId: string, criancaId: string, corpo: CuidadosCrianca) {
  return requisitar<void>(`/editions/${edicaoId}/children/${criancaId}/care`, { method: "PUT", body: corpo });
}
