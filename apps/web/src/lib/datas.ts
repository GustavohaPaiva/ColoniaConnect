const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function analisarDataIso(valor: string | null | undefined) {
  if (!valor) return null;
  const correspondencia = ISO.exec(valor);
  if (!correspondencia) return null;
  const ano = Number(correspondencia[1]);
  const mes = Number(correspondencia[2]);
  const dia = Number(correspondencia[3]);
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) return null;
  return data;
}

export function formatarIso(data: Date) {
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mes}-${dia}`;
}

export function formatarDataBrasileira(valor: string) {
  const data = analisarDataIso(valor);
  if (!data) return "";
  const dia = String(data.getDate()).padStart(2, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${data.getFullYear()}`;
}

export function hojeIso() {
  const agora = new Date();
  return formatarIso(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()));
}

export function somarDias(iso: string, quantidade: number) {
  const data = analisarDataIso(iso);
  if (!data) return iso;
  return formatarIso(new Date(data.getFullYear(), data.getMonth(), data.getDate() + quantidade));
}

export function dataDesabilitada(iso: string, minimo?: string, maximo?: string) {
  if (minimo && analisarDataIso(minimo) && iso < minimo) return true;
  if (maximo && analisarDataIso(maximo) && iso > maximo) return true;
  return false;
}

export function anoDesabilitado(ano: number, minimo?: string, maximo?: string) {
  const terminaAntesDoMinimo = dataDesabilitada(`${ano}-12-31`, minimo);
  const comecaDepoisDoMaximo = dataDesabilitada(`${ano}-01-01`, undefined, maximo);
  return terminaAntesDoMinimo || comecaDepoisDoMaximo;
}

export function mesDesabilitado(ano: number, mes: number, minimo?: string, maximo?: string) {
  const inicio = formatarIso(new Date(ano, mes, 1));
  const fim = formatarIso(new Date(ano, mes + 1, 0));
  return dataDesabilitada(fim, minimo) || dataDesabilitada(inicio, undefined, maximo);
}

export function gradeDoMes(ano: number, mes: number) {
  const primeiroDia = new Date(ano, mes, 1).getDay();
  const quantidade = new Date(ano, mes + 1, 0).getDate();
  const anterior = new Date(ano, mes, 0).getDate();
  const celulas: string[] = [];
  for (let indice = primeiroDia; indice > 0; indice -= 1) {
    celulas.push(formatarIso(new Date(ano, mes - 1, anterior - indice + 1)));
  }
  for (let dia = 1; dia <= quantidade; dia += 1) celulas.push(formatarIso(new Date(ano, mes, dia)));
  while (celulas.length % 7 !== 0) {
    const ultima = analisarDataIso(celulas[celulas.length - 1]);
    if (!ultima) break;
    celulas.push(formatarIso(new Date(ultima.getFullYear(), ultima.getMonth(), ultima.getDate() + 1)));
  }
  return celulas;
}

export function inicioDaJanela(ano: number, tamanho = 12) {
  return Math.floor(ano / tamanho) * tamanho;
}

export function tituloDoMes(ano: number, mes: number) {
  const nome = MESES[mes] ?? "";
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
}
