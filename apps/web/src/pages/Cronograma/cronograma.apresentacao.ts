import { formatarDataBrasileira } from "../../lib/datas";

export function diasDoCronograma(diasOficiais: readonly string[]) {
  return [...new Set(diasOficiais.filter(Boolean))].sort();
}

export function diaDoCronograma(diasOficiais: readonly string[], diaAtual: string) {
  const dias = diasDoCronograma(diasOficiais);
  if (dias.includes(diaAtual)) return diaAtual;
  return dias[0] ?? "";
}

export function opcoesDiaCronograma(diasOficiais: readonly string[]) {
  return diasDoCronograma(diasOficiais).map((dia) => ({
    valor: dia,
    rotulo: formatarDataBrasileira(dia),
  }));
}
