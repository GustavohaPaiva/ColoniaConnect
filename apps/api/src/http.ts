import type { FastifyReply } from "fastify";
import { z } from "zod";

export class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

export type AccessDenial = "unauthenticated" | "password" | "forbidden" | "closed";

export function deny(reply: FastifyReply, reason: AccessDenial) {
  if (reason === "unauthenticated") return reply.code(401).send({ message: "Entre novamente." });
  if (reason === "password") return reply.code(403).send({ message: "Troque a senha para continuar." });
  if (reason === "closed") return reply.code(409).send({ message: "Esta edição está encerrada e não pode ser alterada." });
  return reply.code(403).send({ message: "Acesso indisponível." });
}

function friendly(error: z.ZodError) {
  const message = error.issues.find((issue) => issue.message && !/invalid|expected|received|too small|too big/i.test(issue.message))?.message;
  return message ?? "Confira os dados informados.";
}

/** DELETE sem corpo não declara Content-Type. Os demais métodos de escrita precisam ser JSON. */
export function acceptsMutationFormat(method: string, contentType: string | undefined) {
  const mediaType = contentType?.split(";")[0]?.trim().toLowerCase();
  if (!mediaType) return method === "DELETE";
  return mediaType === "application/json";
}

export function readInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, friendly(parsed.error));
  return parsed.data;
}

function textoDoErro(error: unknown, depth = 0): string {
  if (!error || typeof error !== "object" || depth > 4) return "";
  const atual = error as { message?: unknown; meta?: { message?: unknown }; cause?: unknown };
  return [atual.message, atual.meta?.message, textoDoErro(atual.cause, depth + 1)]
    .filter((item): item is string => typeof item === "string")
    .join("\n");
}

/** Traduz as restrições desta etapa para a mensagem mostrada na interface. */
export function databaseConstraintMessage(error: unknown) {
  const texto = textoDoErro(error);
  if (texto.includes("faixa_etaria_sobreposta")) return "Esta faixa etária coincide com outra turma ativa desta edição.";
  if (texto.includes("faixa_etaria_invertida")) return "A idade mínima não pode ser maior que a idade máxima.";
  if (texto.includes("matricula_em_turma_inativa")) return "Esta turma está inativa e não recebe novas matrículas.";
  if (texto.includes("atribuicao_em_destino_inativo")) return "Este registro está inativo e não recebe novas atribuições.";
  if (texto.includes("financeiro_nao_e_equipe")) return "Financeiro é um módulo do sistema e não recebe participação de equipe.";
  if (texto.includes("participations_one_active_classroom_coordinator") || texto.includes("participations_one_active_team_coordinator")) {
    return "Já existe um coordenador ativo neste destino.";
  }
  if (texto.includes("participations_volunteer_classroom_key") || texto.includes("participations_volunteer_team_key")) {
    return "Esta pessoa já tem participação neste destino.";
  }
  if (texto.includes("participations_one_destination_check")) return "A participação precisa de uma turma ou de uma equipe.";
  if (texto.includes("Registros históricos de voluntário não podem ser excluídos.")) return "Registros históricos de voluntário não podem ser excluídos.";
  return null;
}

export function decodeFile(base64: string | undefined, label: string) {
  if (!base64) return null;
  const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ""), "base64");
  if (!data.length || data.length > 1_500_000) throw new HttpError(400, `${label} precisa ter até 1,5 MB.`);
  return data;
}

export function phoneDigits(value: string | null | undefined) {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (!/^\d{10,11}$/.test(digits)) throw new HttpError(400, "Informe o telefone com DDD, usando 10 ou 11 dígitos.");
  return digits;
}
