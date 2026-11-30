import { requisitar } from "@/services/api";
import type { RespostaChamadas, RespostaEquipe } from "./chamada.types";

export function listarChamadas(edicaoId: string, dia: string) {
  return requisitar<RespostaChamadas>(`/editions/${edicaoId}/calls?date=${dia}`);
}

export function listarEquipeDia(edicaoId: string, dia: string) {
  return requisitar<RespostaEquipe>(`/editions/${edicaoId}/staff?date=${dia}`);
}

export function marcarChamada(edicaoId: string, chamadaId: unknown, dia: string, enrollmentId: string | null, status: "PRESENT" | "ABSENT") {
  return requisitar(`/editions/${edicaoId}/calls/${chamadaId}`, { method: "PUT", body: { date: dia, marks: [{ enrollmentId, status }] } });
}

export function marcarEquipe(edicaoId: string, dia: string, volunteerId: string | null, status: "PRESENT" | "ABSENT") {
  return requisitar(`/editions/${edicaoId}/staff`, { method: "PUT", body: { date: dia, marks: [{ volunteerId, status }] } });
}

export function encerrarChamada(edicaoId: string, chamadaId: unknown, dia: string) {
  return requisitar(`/editions/${edicaoId}/calls/${chamadaId}/close`, { method: "POST", body: { date: dia } });
}

export function reabrirChamada(edicaoId: string, chamadaId: unknown, dia: string, justification: string): Promise<void> {
  return requisitar(`/editions/${edicaoId}/calls/${chamadaId}/reopen`, { method: "POST", body: { date: dia, justification } });
}

export function salvarVisitantes(edicaoId: string, dia: string, quantidade: number): Promise<void> {
  return requisitar(`/editions/${edicaoId}/visitors`, { method: "PUT", body: { date: dia, count: quantidade } });
}
