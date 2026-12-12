import { addDays, parseIsoDate, prayerMomentLabels, prayerMoments, selectOperationalDay, sortedUniqueDates, todayInSaoPaulo, utcDate, type PrayerMoment } from "@colonia/shared";

const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"] as const;
const SEMANA_CURTA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;

export function diasDaEdicao(inicio: string, fim: string) {
  if (!parseIsoDate(inicio) || !parseIsoDate(fim) || inicio > fim) return [];
  const dias: string[] = [];
  let atual = inicio;
  while (atual <= fim && dias.length < 400) {
    dias.push(atual);
    atual = addDays(atual, 1);
  }
  return dias;
}

export function selecionarDiaColonia(inicio: string, fim: string, hoje: string) {
  const dias = diasDaEdicao(inicio, fim);
  if (!dias.length) return "";
  if (dias.includes(hoje)) return hoje;
  return dias.find((dia) => dia > hoje) ?? dias[dias.length - 1];
}

export function diasOficiaisOrdenados(dias: readonly string[]) {
  return sortedUniqueDates(dias);
}

export function diaOficialInicial(dias: readonly string[], hoje: string) {
  return selectOperationalDay(dias, hoje);
}

export function atribuicoesDoDia<T extends { date: string; kind: string }>(itens: readonly T[], dia: string, kind: string) {
  if (!parseIsoDate(dia)) return [];
  return itens.filter((item) => item.date === dia && item.kind === kind);
}

export function momentosOracaoDoDia<T extends { date: string; kind: string; prayerMoment: PrayerMoment | null }>(itens: readonly T[], dia: string) {
  if (!parseIsoDate(dia)) return [];
  const doDia = itens.filter((item) => item.date === dia && item.kind === "PRAYER");
  return prayerMoments.map((momento) => ({
    momento,
    rotulo: prayerMomentLabels[momento],
    responsaveis: doDia.filter((item) => item.prayerMoment === momento),
  }));
}

export function rotuloDiaColonia(iso: string) {
  if (!parseIsoDate(iso)) return null;
  const indice = utcDate(iso).getUTCDay();
  const semana = SEMANA[indice] ?? "";
  const curta = SEMANA_CURTA[indice] ?? "";
  const [ano, mes, dia] = iso.split("-");
  const data = `${dia}/${mes}`;
  return {
    semana: curta,
    data,
    dia: String(Number(dia)),
    mes: MESES_CURTOS[Number(mes) - 1] ?? "",
    completo: `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${data}/${ano}`,
    acessivel: `${semana}, ${data}/${ano}`,
  };
}

export type DiaFaixa = { iso: string; disponivel: boolean };

export function faixaDiasColonia(disponiveis: readonly string[]): DiaFaixa[] {
  const validos = [...new Set(disponiveis.filter((dia) => parseIsoDate(dia) !== null))].sort();
  if (!validos.length) return [];
  const conjunto = new Set(validos);
  const faixa: DiaFaixa[] = [];
  let atual = validos[0] ?? "";
  const fim = validos[validos.length - 1] ?? "";
  while (atual && atual <= fim && faixa.length < 400) {
    faixa.push({ iso: atual, disponivel: conjunto.has(atual) });
    atual = addDays(atual, 1);
  }
  return faixa;
}

export type MomentoColonia = { dia: string; hora: string };
export type SituacaoAtividade = "andamento" | "futura";

export function relogioColonia(agora = new Date()): MomentoColonia {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(agora);
  const ler = (tipo: Intl.DateTimeFormatPartTypes) => (partes.find((parte) => parte.type === tipo)?.value ?? "00").replace(/\D/g, "").padStart(2, "0").slice(-2);
  return { dia: todayInSaoPaulo(agora), hora: `${ler("hour")}:${ler("minute")}` };
}

export function situacaoAtividade(
  atividade: { date: string; startTime: string; endTime: string | null },
  momento: MomentoColonia,
): SituacaoAtividade | null {
  if (atividade.date !== momento.dia) return null;
  if (atividade.startTime > momento.hora) return "futura";
  if (atividade.endTime && momento.hora < atividade.endTime) return "andamento";
  return null;
}

export function ordenarAtividades<T extends { id?: string; startTime: string; endTime: string | null; title: string }>(itens: T[]) {
  return itens.slice().sort((esquerda, direita) =>
    esquerda.startTime.localeCompare(direita.startTime)
    || (esquerda.endTime ?? "99:99").localeCompare(direita.endTime ?? "99:99")
    || esquerda.title.localeCompare(direita.title, "pt-BR")
    || (esquerda.id ?? "").localeCompare(direita.id ?? ""));
}
