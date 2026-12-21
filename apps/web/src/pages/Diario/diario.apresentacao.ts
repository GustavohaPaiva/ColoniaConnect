import type { DiaryKind, DiaryRevisionAction, PermissionGrant } from "@colonia/shared";
import { hasGrant, isOperationalDate } from "@colonia/shared";
import { formatarDataBrasileira } from "../../lib/datas";
import type { RascunhoRelato, RelatoResumo } from "./diario.types";

export function podeVerDiario(concessoes: readonly PermissionGrant[]) {
  return hasGrant(concessoes, "diary:read");
}

export function podeCriarRelato(
  concessoes: readonly PermissionGrant[],
  somenteLeitura: boolean,
  diasOficiais: readonly string[],
  dia: string,
) {
  return hasGrant(concessoes, "diary:create") && !somenteLeitura && isOperationalDate(dia) && diasOficiais.includes(dia);
}

export const rotulosTipoRelato: Record<DiaryKind, string> = {
  ACTIVITY: "Atividade",
  OBSERVATION: "Observação",
  HAPPENING: "Acontecimento",
};

export const rotulosRevisao: Record<DiaryRevisionAction, string> = {
  CREATED: "Registro",
  EDITED: "Alteração",
  WITHDRAWN: "Retirada",
};

export const opcoesTipoRelato = (
  Object.entries(rotulosTipoRelato) as Array<[DiaryKind, string]>
).map(([valor, rotulo]) => ({ valor, rotulo }));

export const classesLinhaRelato =
  "flex w-full flex-col gap-3 rounded-[22px] border border-[#e2e9f1] bg-white p-4 text-left shadow-[0_1px_2px_#18324b08] transition-colors hover:border-[#b9d4ee] focus-visible:shadow-[0_0_0_3px_#287bcd33] focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between";

export const classesAcoesRelato = "flex flex-col gap-2 sm:flex-row sm:flex-wrap";

export function relatosDoDia<T extends { date: string }>(
  relatos: readonly T[],
  dia: string,
) {
  return relatos.filter((relato) => relato.date === dia);
}

export function alternarRelato(abertoId: string | null, id: string) {
  return abertoId === id ? null : id;
}

const fuso = "America/Sao_Paulo";

export function horarioRelato(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: fuso,
  });
}

export function diaDoRelato(valor: string) {
  return formatarDataBrasileira(valor);
}

export function resumoRelato(relato: RelatoResumo) {
  return {
    titulo: relato.title,
    tipo: rotulosTipoRelato[relato.kind],
    autor: relato.authorName,
    horario: horarioRelato(relato.createdAt),
    dia: diaDoRelato(relato.date),
    retirado: Boolean(relato.withdrawnAt),
  };
}

export function tituloDoRelato(texto: string) {
  const linha = texto.trim().split("\n")[0] ?? "";
  return linha.trim().slice(0, 140);
}

export function rascunhoValido(rascunho: RascunhoRelato) {
  const texto = rascunho.body.trim();
  return texto.length >= 1 && texto.length <= 2000;
}
