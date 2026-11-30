import { expect, test, vi } from "vitest";
import type { PrismaClient } from "./generated/client.js";
import { accountErrorCode, preflightAccount, assertDevAccountTarget } from "./account-support.js";

function fixture() {
  const db = {
    user: { findUnique: vi.fn().mockResolvedValue({ id: "account", volunteerId: "volunteer", active: true }) },
    volunteer: { findUnique: vi.fn().mockResolvedValue({ id: "volunteer" }) },
    editionAssignment: { findFirst: vi.fn().mockResolvedValue({ editionId: "edition" }) },
  };
  return { db, client: db as unknown as PrismaClient };
}

test("duplicate create stops before reading or changing any credential", async () => {
  const { db, client } = fixture();
  await expect(preflightAccount(client, "create", "coordenacao.geral", "volunteer"))
    .rejects.toThrow("ACCOUNT_EXISTS");
  expect(db.volunteer.findUnique).not.toHaveBeenCalled();
  expect(db.user.findUnique).toHaveBeenCalledWith({ where: { username: "coordenacao.geral" },
    select: { id: true, volunteerId: true, active: true } });
});

test("verification rejects wrong UUID, inactive accounts and missing active assignments", async () => {
  const { db, client } = fixture();
  await expect(preflightAccount(client, "verify", "coord", "other")).rejects.toThrow("ACCOUNT_LINK_MISMATCH");
  db.user.findUnique.mockResolvedValue({ id: "account", volunteerId: "volunteer", active: false });
  await expect(preflightAccount(client, "status", "coord", "volunteer")).rejects.toThrow("ACCOUNT_INACTIVE");
  db.user.findUnique.mockResolvedValue({ id: "account", volunteerId: "volunteer", active: true });
  db.editionAssignment.findFirst.mockResolvedValue(null);
  await expect(preflightAccount(client, "verify", "coord", "volunteer")).rejects.toThrow("ASSIGNMENT_NOT_FOUND");
});

test("sanitized diagnostics never include arbitrary messages or metadata", () => {
  expect(accountErrorCode({ code: "P2002", message: "secret", meta: { password: "secret" } })).toBe("P2002");
  expect(accountErrorCode(new Error("ACCOUNT_EXISTS"))).toBe("ACCOUNT_EXISTS");
  expect(accountErrorCode({ code: "secret", message: "postgres://secret", stack: "secret" })).toBe("UNKNOWN");
  expect(accountErrorCode({ name: "ZodError", message: "secret" })).toBe("INVALID_INPUT");
});

test("account tooling rejects other projects and disabled TLS", () => {
  expect(() => assertDevAccountTarget("postgresql://operator@db.vfwngumtiwhekdpslrur.supabase.co:5432/postgres?sslmode=verify-full")).not.toThrow();
  for (const url of [undefined, "invalid", "postgresql://operator@db.other.supabase.co/postgres?sslmode=verify-full",
    "postgresql://operator@db.vfwngumtiwhekdpslrur.supabase.co/postgres?sslmode=disable"]) {
    expect(() => assertDevAccountTarget(url)).toThrow("TARGET_REJECTED");
  }
});
