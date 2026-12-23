/** Distingue o Prisma real dos clientes parciais dos testes de unidade. */
export function bancoReal(db: object) {
  return typeof (db as { $connect?: unknown }).$connect === "function";
}

export function temConsulta(alvo: unknown, metodo: string) {
  return typeof alvo === "object" && alvo !== null && typeof (alvo as Record<string, unknown>)[metodo] === "function";
}
