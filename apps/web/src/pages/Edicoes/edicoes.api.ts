import { requisitar } from "@/services/api";
import type { EdicaoDetalhe, EdicaoResumo } from "./edicoes.types";

export function listarEdicoes() {
  return requisitar<EdicaoResumo[]>("/editions");
}

export function obterEdicao(edicaoId: string) {
  return requisitar<EdicaoDetalhe>(`/editions/${edicaoId}`);
}

export function criarEdicao(corpo: { year: number; name?: string }) {
  return requisitar<{ id: string }>("/editions", { method: "POST", body: corpo });
}

export function excluirEdicao(edicaoId: string): Promise<void> {
  return requisitar(`/editions/${edicaoId}`, { method: "DELETE" });
}

export function ativarEdicao(edicaoId: string) {
  return requisitar<{ warning: string | null }>(`/editions/${edicaoId}`, { method: "PATCH", body: { activate: true } });
}

export function salvarDiasFuncionamento(edicaoId: string, dates: string[]) {
  return requisitar<{ dates: string[] }>(`/editions/${edicaoId}/operating-days`, { method: "PUT", body: { dates } });
}

export function criarEstruturaEdicao(edicaoId: string) {
  return requisitar(`/editions/${edicaoId}/structure`, { method: "POST", body: {} });
}
