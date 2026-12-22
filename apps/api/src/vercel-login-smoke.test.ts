import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { connectDatabase } from "./db.js";
import { hashPassword, newToken } from "./security.js";

const enabled = process.env.RUN_VERCEL_SMOKE === "1";
test.skipIf(!enabled)("isolated preview login", async () => {
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "vercel-api-adaptation") throw new Error("Preview branch only");
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).hostname.endsWith(".neon.tech")) throw new Error("Isolated Neon database required");
  process.env.VERCEL = "0";
  const { createApp } = await import("./app.js");
  const db = connectDatabase(url);
  const origin = "https://example.invalid";
  const app = await createApp(db, origin);
  const userId = randomUUID();
  const volunteerId = randomUUID();
  const username = `smoke-${randomUUID()}`;
  const password = newToken();
  try {
    await db.user.create({ data: { id: userId, username, passwordHash: await hashPassword(password), volunteer: { create: { id: volunteerId, fullName: "Teste Vercel" } } } });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", headers: { origin }, payload: { username, password } });
    expect(login.statusCode).toBe(204);
    expect(String(login.headers["set-cookie"]).includes("HttpOnly")).toBe(true);
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    const me = await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(200);
    expect(me.json().username).toBe(username);
  } finally {
    try {
      await db.$transaction([
        db.session.deleteMany({ where: { userId } }),
        db.user.deleteMany({ where: { id: userId } }),
        db.volunteer.deleteMany({ where: { id: volunteerId } }),
        ]);
    } finally {
      await app.close();
      await db.$disconnect();
    }
  }
}, 60_000);
