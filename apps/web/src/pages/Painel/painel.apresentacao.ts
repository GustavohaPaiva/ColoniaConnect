import { addDays, parseIsoDate, utcDate } from "@colonia/shared";

const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"] as const;
const SEMANA_CURTA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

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
    completo: `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${data}/${ano}`,
    acessivel: `${semana}, ${data}/${ano}`,
  };
}

export function ordenarAtividades<T extends { id?: string; startTime: string; endTime: string | null; title: string }>(itens: T[]) {
  return itens.slice().sort((esquerda, direita) =>
    esquerda.startTime.localeCompare(direita.startTime)
    || (esquerda.endTime ?? "99:99").localeCompare(direita.endTime ?? "99:99")
    || esquerda.title.localeCompare(direita.title, "pt-BR")
    || (esquerda.id ?? "").localeCompare(direita.id ?? ""));
}
