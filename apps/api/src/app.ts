import Fastify, { type FastifyRequest, type FastifyReply, type FastifyError } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { changePasswordSchema, loginSchema, type Viewer } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { createAccess } from "./access.js";
import { edicoesVisiveis } from "./acesso-edicao.js";
import { registerAccessAdmin } from "./acesso-routes.js";
import { acceptsMutationFormat, databaseConstraintMessage, HttpError } from "./http.js";
import { registerColony } from "./colony-routes.js";
import { registerDistribution } from "./distribuicao-routes.js";
import { registerOrganization } from "./organizacao-routes.js";
import { registerPeople } from "./people-routes.js";
import { registerVolunteers } from "./volunteer-routes.js";
import { registerVolunteerNotes } from "./volunteer-notes-routes.js";
import { registerPresentations } from "./presentation-routes.js";
import { registerDiary } from "./diary-routes.js";
import { registerWork } from "./work-routes.js";
import { digestToken, hashPassword, newToken, sessionDuration, verifyPassword } from "./security.js";

export type AppOptions = {
  authMax?: number;
  now?: () => Date;
  beforeEditionCloseCommit?: () => Promise<void>;
};

export async function createApp(db: PrismaClient, origin: string, options?: AppOptions) {
  const parsedOrigin = new URL(origin);
  const secure = parsedOrigin.protocol === "https:";
  if (parsedOrigin.origin !== origin || (!secure &&
      (parsedOrigin.protocol !== "http:" || process.env.NODE_ENV === "production" ||
        !["localhost", "127.0.0.1"].includes(parsedOrigin.hostname)))) {
    throw new Error("APP_ORIGIN deve ser uma origem HTTPS ou localhost em desenvolvimento.");
  }
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? "info", redact: ["req.body.password", "req.body.currentPassword", "req.body.newPassword", "req.body.temporaryPassword", "req.body.receiptBase64", "req.body.logoBase64", "req.body.neuro", "req.body.neuro.condition", "req.body.neuro.notes", "req.body.neuroCondition", "req.body.neuroNotes", "req.body.body", "req.body.title", "req.body.description"] },
    bodyLimit: 3 * 1024 * 1024,
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error instanceof HttpError) return reply.code(error.statusCode).send({ message: error.message });
    const code = "code" in error ? String(error.code) : "";
    if (code === "P2002") return reply.code(409).send({ message: "Este registro já existe." });
    if (code === "P2003") return reply.code(400).send({ message: "Há um vínculo inválido nos dados informados." });
    if (code === "P2025") return reply.code(404).send({ message: "Registro não encontrado." });
    if (code === "P2034") return reply.code(409).send({ message: "Outra pessoa atualizou este dado ao mesmo tempo. Tente novamente." });
    const restricao = databaseConstraintMessage(error);
    if (restricao) return reply.code(409).send({ message: restricao });
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error({ code }, "Request failed");
    const message = status === 429 ? "Muitas tentativas. Aguarde um minuto."
      : status >= 500 ? "Não foi possível concluir a solicitação." : "Solicitação inválida.";
    return reply.code(status).send({ message });
  });

  const cookieName = secure ? "__Host-colonia_session" : "colonia_session";
  const crossSite = process.env.CROSS_SITE_COOKIE === "true";
  if (crossSite && !secure) throw new Error("CROSS_SITE_COOKIE exige uma origem HTTPS.");
  const cookieOptions = {
    httpOnly: true,
    secure,
    sameSite: crossSite ? "none" : "lax",
    partitioned: crossSite,
    path: "/",
  } as const;
  const dummyHash = await hashPassword(newToken());
  const authLimit = { rateLimit: { max: options?.authMax ?? 8, timeWindow: "1 minute" } };
  const access = createAccess(db, cookieName);

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    if (crossSite) {
      reply.header("Vary", "Origin");
      if (request.headers.origin === origin) {
        reply.header("Access-Control-Allow-Origin", origin);
        reply.header("Access-Control-Allow-Credentials", "true");
      }
    }
    const declaredType = request.headers["content-type"];
    const contentType = Array.isArray(declaredType) ? declaredType[0] : declaredType;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) &&
        (request.headers.origin !== origin || !acceptsMutationFormat(request.method, contentType))) {
      return reply.code(403).send({ message: "Origem ou formato inválido." });
    }
  });

  if (crossSite) {
    app.options("/api/v1/*", async (request, reply) => {
      if (request.headers.origin !== origin) return reply.code(403).send();
      return reply
        .header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE")
        .header("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key")
        .code(204)
        .send();
    });
  }

  function requestTokenHash(request: FastifyRequest) {
    const token = request.cookies[cookieName];
    return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? digestToken(token) : undefined;
  }

  const unauthorized = (reply: FastifyReply) => reply.code(401).send({ message: "Entre novamente." });
  const invalid = (reply: FastifyReply) => reply.code(400).send({ message: "Confira os dados informados." });

  app.get("/api/v1/health", async () => ({ status: "ok" }));

  app.post("/api/v1/auth/login", { config: authLimit }, async (request, reply) => {
    const credentials = loginSchema.safeParse(request.body);
    if (!credentials.success) return invalid(reply);
    const { username, password } = credentials.data;
    const user = await db.user.findUnique({ where: { username } });
    const valid = await verifyPassword(user?.passwordHash ?? dummyHash, password);
    if (!user?.active || !valid) return reply.code(401).send({ message: "Usuário ou senha inválidos." });
    const token = newToken();
    const previousTokenHash = requestTokenHash(request);
    const created = await db.$transaction(async (tx) => {
      const current = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM colonia.users WHERE id = ${user.id}::uuid AND password_hash = ${user.passwordHash} AND active FOR UPDATE`;
      if (current.length === 0) return false;
      if (previousTokenHash) await tx.session.deleteMany({ where: { tokenHash: previousTokenHash } });
      await tx.session.create({ data: { tokenHash: digestToken(token), userId: user.id, expiresAt: new Date(Date.now() + sessionDuration * 1000) } });
      return true;
    });
    if (!created) return unauthorized(reply);
    return reply.setCookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration }).code(204).send();
  });

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const tokenHash = requestTokenHash(request);
    if (tokenHash) await db.session.deleteMany({ where: { tokenHash } });
    return reply.clearCookie(cookieName, cookieOptions).code(204).send();
  });

  app.post("/api/v1/auth/password", { config: authLimit }, async (request, reply) => {
    const session = await db.session.findUnique({ where: { tokenHash: requestTokenHash(request) ?? "" }, include: { user: true } });
    if (!session || session.expiresAt <= new Date() || !session.user.active) return unauthorized(reply);
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success || !await verifyPassword(session.user.passwordHash, parsed.data.currentPassword)) return invalid(reply);
    const passwordHash = await hashPassword(parsed.data.newPassword);
    const updated = await db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: session.userId, active: true, passwordHash: session.user.passwordHash, sessions: { some: { tokenHash: session.tokenHash, expiresAt: { gt: new Date() } } } },
        data: { passwordHash, mustChangePassword: false },
      });
      if (result.count === 0) return false;
      await tx.session.deleteMany({ where: { userId: session.userId } });
      await tx.auditLog.create({ data: { actorId: session.userId, action: "password.changed" } });
      return true;
    });
    if (!updated) return unauthorized(reply);
    return reply.clearCookie(cookieName, cookieOptions).code(204).send();
  });

  app.get("/api/v1/auth/me", async (request, reply) => {
    const current = await access.actor(request);
    if (!current) return unauthorized(reply);
    const conta = db.user?.findUnique
      ? await db.user.findUnique({ where: { id: current.userId }, select: { generalCoordination: true, active: true } })
      : null;
    return {
      name: current.name,
      username: current.username,
      mustChangePassword: current.mustChangePassword,
      generalCoordination: Boolean(conta?.active && conta.generalCoordination) && !current.mustChangePassword,
      editions: current.mustChangePassword ? [] : await edicoesVisiveis(db, current.volunteerId),
    } satisfies Viewer;
  });

  const agora = options?.now ?? (() => new Date());
  registerPeople(app, db, access);
  registerVolunteers(app, db, access);
  registerVolunteerNotes(app, db, access);
  registerColony(app, db, access, { now: agora, beforeEditionCloseCommit: options?.beforeEditionCloseCommit });
  registerOrganization(app, db, access);
  registerDistribution(app, db, access);
  registerAccessAdmin(app, db, access);
  registerWork(app, db, access, agora);
  registerPresentations(app, db, access);
  registerDiary(app, db, access);
  return app;
}


// Vercel detects this file before server.ts; start Fastify only on Vercel.
let vercelServer: import("node:http").Server | undefined;
if (process.env.VERCEL === "1") {
  const { connectDatabase } = await import("./db.js");
  const database = connectDatabase();
  const app = await createApp(database, process.env.APP_ORIGIN ?? "http://localhost:5173");
  app.addHook("onClose", () => database.$disconnect());
  await app.ready();
  vercelServer = app.server;
}

export default vercelServer;
