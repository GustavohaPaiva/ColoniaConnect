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
