import { requisitar } from "@/services/api";
import type { CardapioDia, DadosCozinha } from "./cozinha.types";

export function obterCozinha(edicaoId: string, dia: string) {
  return requisitar<DadosCozinha>(`/editions/${edicaoId}/kitchen?date=${dia}`);
}

export function salvarCardapio(edicaoId: string, dia: string, cardapio: CardapioDia): Promise<void> {
  return requisitar(`/editions/${edicaoId}/menu`, { method: "PUT", body: { date: dia, ...cardapio } });
}
