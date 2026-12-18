import type { PrismaClient } from "./generated/client.js";

const operatorCodes = new Set([
  "ACCOUNT_EXISTS", "VOLUNTEER_NOT_FOUND", "ACCOUNT_NOT_FOUND", "VOLUNTEER_ALREADY_LINKED",
  "ACCOUNT_LINK_MISMATCH", "ACCOUNT_INACTIVE", "ACCESS_NOT_FOUND", "ASSIGNMENT_NOT_FOUND",
  "TARGET_REJECTED", "LOGIN_FAILED", "PROFILE_FAILED", "LOGOUT_FAILED", "PASSWORD_GATE_FAILED", "INVALID_PASSWORD",
]);

// Never print messages, metadata, query text, URLs, hashes or stacks.
export function accountErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "UNKNOWN";
  const e = error as { code?: unknown; message?: unknown; name?: unknown };
  if (typeof e.code === "string" &&
      (/^P[0-9]{4}$/.test(e.code) || ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "ECONNRESET",
        "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN",
        "23505", "23503", "42501"].includes(e.code))) return e.code;
  if (typeof e.message === "string" && operatorCodes.has(e.message)) return e.message;
  return e.name === "ZodError" ? "INVALID_INPUT" : "UNKNOWN";
}

export async function preflightAccount(db: PrismaClient, operation: string, username: string, volunteerId?: string) {
  const account = await db.user.findUnique({ where: { username },
    select: { id: true, volunteerId: true, active: true } });
  if (operation === "create" && account) throw new Error("ACCOUNT_EXISTS");
  if (operation !== "create" && !account) throw new Error("ACCOUNT_NOT_FOUND");
  if (volunteerId) {
    const volunteer = await db.volunteer.findUnique({ where: { id: volunteerId }, select: { id: true } });
    if (!volunteer) throw new Error("VOLUNTEER_NOT_FOUND");
    if (account && account.volunteerId !== volunteerId) throw new Error("ACCOUNT_LINK_MISMATCH");
    if (operation === "create" && await db.user.findUnique({ where: { volunteerId }, select: { id: true } })) {
      throw new Error("VOLUNTEER_ALREADY_LINKED");
    }
    const acesso = await db.editionAccess.findFirst({
      where: { volunteerId, active: true, edition: { status: "ACTIVE" } }, select: { editionId: true },
    });
    if (!acesso) throw new Error("ACCESS_NOT_FOUND");
  }
  if (account && !account.active) throw new Error("ACCOUNT_INACTIVE");
}

export function assertDevAccountTarget(connectionString: string | undefined) {
  try {
    const url = new URL(connectionString ?? "");
    const ref = "vfwngumtiwhekdpslrur";
    const validHost = url.hostname === `db.${ref}.supabase.co` ||
      (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username).endsWith(`.${ref}`));
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !validHost ||
        (url.port && url.port !== "5432") || (url.searchParams.has("schema") && url.searchParams.get("schema") !== "colonia") ||
        url.searchParams.get("sslmode") !== "verify-full" || process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
      throw new Error("TARGET_REJECTED");
    }
  } catch {
    throw new Error("TARGET_REJECTED");
  }
}
