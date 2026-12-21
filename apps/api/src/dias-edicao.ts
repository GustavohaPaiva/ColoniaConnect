import { isOperationalDate, isPreparatoryDate, isoDate } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { HttpError } from "./http.js";

export const MENSAGEM_DIA_PREPARACAO = "Os dias de preparação, de segunda a sexta, não recebem registros operacionais.";
export const MENSAGEM_RELATORIO_OPERACIONAL = "Os relatórios operacionais consideram somente sábados e domingos da edição.";

export async function listOperatingDays(db: PrismaClient, editionId: string) {
  const rows = await db.editionOperatingDay.findMany({ where: { editionId }, select: { date: true }, orderBy: { date: "asc" } });
  return rows.map((row) => isoDate(row.date));
}

export function assertOperationalEditionDay(date: string, operatingDays: readonly string[], emptyMessage: string) {
  if (operatingDays.length === 0) throw new HttpError(400, emptyMessage);
  if (!operatingDays.includes(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
  if (!isOperationalDate(date)) throw new HttpError(400, MENSAGEM_DIA_PREPARACAO);
  return date;
}

export function assertOperationalReportDate(date: string, operatingDays?: readonly string[]) {
  if (isPreparatoryDate(date)) throw new HttpError(400, MENSAGEM_RELATORIO_OPERACIONAL);
  if (operatingDays) {
    if (operatingDays.length === 0) throw new HttpError(400, "Cadastre os dias oficiais de funcionamento antes de emitir o relatório operacional.");
    if (!operatingDays.includes(date)) throw new HttpError(400, "A data precisa ser um dos dias de funcionamento da edição.");
  }
  return date;
}
