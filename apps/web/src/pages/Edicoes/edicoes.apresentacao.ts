import { EDITION_YEAR_MAX, EDITION_YEAR_MIN, isWeekendDate, parseIsoDate, utcDate } from "@colonia/shared";

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;
const SEMANA_CURTA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
const SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
] as const;

export const gradeCartoes = "grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3";

export function tituloMesEdicao(ano: number, mes: number) {
  const nome = MESES[mes] ?? "";
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
}

export function anosSelecionaveis(referencia = new Date().getFullYear()) {
  const proximo = Math.min(EDITION_YEAR_MAX, Math.max(EDITION_YEAR_MIN, referencia + 1));
  const anos: number[] = [];
  for (let ano = proximo; ano >= EDITION_YEAR_MIN; ano -= 1) anos.push(ano);
  for (let ano = proximo + 1; ano <= EDITION_YEAR_MAX; ano += 1) anos.push(ano);
  return anos;
}

export function diasRegistrados(dias: readonly string[]) {
  return [...new Set(dias.filter((dia) => parseIsoDate(dia) !== null))].sort();
}

export function rotuloDataCurta(iso: string) {
  if (!parseIsoDate(iso)) return iso;
  const data = utcDate(iso);
  const dia = String(data.getUTCDate()).padStart(2, "0");
  const mes = MESES_CURTOS[data.getUTCMonth()] ?? "";
  const semana = SEMANA_CURTA[data.getUTCDay()] ?? "";
  return `${semana} ${dia}/${mes}`;
}

export function rotuloDataCompleta(iso: string) {
  if (!parseIsoDate(iso)) return iso;
  const data = utcDate(iso);
  const dia = String(data.getUTCDate()).padStart(2, "0");
  const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
  const semana = SEMANA[data.getUTCDay()] ?? "";
  return `${semana}, ${dia}/${mes}/${data.getUTCFullYear()}`;
}

export function podeSelecionarDia(iso: string, anoEdicao: number) {
  if (!parseIsoDate(iso)) return false;
  if (Number(iso.slice(0, 4)) !== anoEdicao) return false;
  return isWeekendDate(iso);
}

export function celulasDoMesNoAno(ano: number, mes: number) {
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const deslocamento = primeiro.getUTCDay();
  const total = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const celulas: Array<{ iso: string; noMes: boolean }> = [];
  for (let indice = 0; indice < deslocamento; indice += 1) {
    const data = new Date(Date.UTC(ano, mes, 1 - (deslocamento - indice)));
    celulas.push({
      iso: `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}-${String(data.getUTCDate()).padStart(2, "0")}`,
      noMes: false,
    });
  }
  for (let dia = 1; dia <= total; dia += 1) {
    celulas.push({
      iso: `${ano}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`,
      noMes: true,
    });
  }
  while (celulas.length % 7 !== 0) {
    const ultima = celulas[celulas.length - 1]!;
    const [y, m, d] = ultima.iso.split("-").map(Number);
    const data = new Date(Date.UTC(y!, m! - 1, d! + 1));
    celulas.push({
      iso: `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}-${String(data.getUTCDate()).padStart(2, "0")}`,
      noMes: false,
    });
  }
  return celulas;
}

export function podeConfirmarEncerramento(texto: string) {
  return texto === "ENCERRAR";
}
