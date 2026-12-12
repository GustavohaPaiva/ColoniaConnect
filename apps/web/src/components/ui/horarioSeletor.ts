export function mascararHorario(texto: string) {
  const digitos = texto.replace(/\D/g, "").slice(0, 4);
  if (digitos.length <= 2) return digitos;
  return `${digitos.slice(0, 2)}:${digitos.slice(2)}`;
}

export function horarioValido(valor: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);
}

export function ajustarHorario(valor: string, minutos: number) {
  const base = horarioValido(valor) ? valor : "08:00";
  const [hora, minuto] = base.split(":").map(Number);
  const total = (((hora ?? 0) * 60 + (minuto ?? 0) + minutos) % (24 * 60) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
