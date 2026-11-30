import { stdin } from "node:process";
import { newPasswordSchema, usernameSchema } from "@colonia/shared";
import { z } from "zod";
import { connectDatabase } from "./db.js";
import { hashPassword } from "./security.js";
import { accountErrorCode, preflightAccount, assertDevAccountTarget } from "./account-support.js";
import { createApp } from "./app.js";

const [operation, inputUsername, inputId] = process.argv.slice(2);
let db: ReturnType<typeof connectDatabase> | undefined;
try {
  assertDevAccountTarget(process.env.DATABASE_URL);
  db = connectDatabase();
  if (!inputUsername || !["create", "reset", "verify", "status"].includes(operation) || (stdin.isTTY && operation !== "status")) {
    throw new Error("Use account -- create|verify|status USUARIO VOLUNTEER_ID ou account -- reset USUARIO; senha somente via stdin (exceto status).");
  }

  const username = usernameSchema.parse(inputUsername);
  const volunteerId = operation !== "reset" ? z.uuid().parse(inputId) : undefined;
  await preflightAccount(db, operation, username, volunteerId);
  if (operation === "status") {
    console.log("Conta ativa e vínculo confirmados. Nenhuma credencial foi lida ou alterada.");
  } else {
    stdin.setEncoding("utf8");
    let input = "";
    for await (const chunk of stdin) {
      input += chunk;
      if (input.length > 130) throw new Error("INVALID_PASSWORD");
    }
    const password = (operation === "verify" ? z.string().min(1).max(128) : newPasswordSchema).safeParse(input.replace(/\r?\n$/, ""));
    if (!password.success) throw new Error("INVALID_PASSWORD");
    if (operation === "verify") {
      const origin = "http://localhost:5173";
      const app = await createApp(db, origin);
      let cookie = "";
      try {
        const login = await app.inject({ method: "POST", url: "/api/v1/auth/login",
        headers: { origin }, payload: { username, password: password.data } });
        if (login.statusCode !== 204) throw new Error("LOGIN_FAILED");
        cookie = String(login.headers["set-cookie"]).split(";")[0];
        const me = await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: { cookie } });
        if (me.statusCode !== 200) throw new Error("PROFILE_FAILED");
        const viewer = me.json();
        if (viewer.mustChangePassword) {
          if (viewer.editions.length !== 0) throw new Error("PASSWORD_GATE_FAILED");
          const assignment = await db.editionAssignment.findFirstOrThrow({
            where: { volunteerId, active: true, edition: { status: "ACTIVE" } },
            select: { editionId: true },
          });
          const panel = await app.inject({ method: "GET",
          url: `/api/v1/editions/${assignment.editionId}/classrooms`, headers: { cookie } });
          if (panel.statusCode !== 403) throw new Error("PASSWORD_GATE_FAILED");
        } else if (!viewer.editions.length) throw new Error("PROFILE_FAILED");
        console.log(viewer.mustChangePassword
        ? "Login validado. Troca obrigatória ativa; painel bloqueado até a troca."
        : "Login validado. Perfil e edições disponíveis confirmados.");
      } finally {
        if (cookie) {
          const logout = await app.inject({ method: "POST", url: "/api/v1/auth/logout",
          headers: { origin, cookie }, payload: {} });
          if (logout.statusCode !== 204) throw new Error("LOGOUT_FAILED");
        }
        await app.close();
      }
    } else {
      const passwordHash = await hashPassword(password.data);
      await db.$transaction(async (tx) => {
        const account = volunteerId
        ? await tx.user.create({ data: { username, volunteerId, passwordHash, mustChangePassword: true } })
        : await tx.user.update({ where: { username }, data: { passwordHash, mustChangePassword: true } });
        await tx.session.deleteMany({ where: { userId: account.id } });
        await tx.auditLog.create({
          data: { action: volunteerId ? "account.created.by_operator" : "password.reset.by_operator", targetId: account.id },
        });
      });
      console.log("Conta atualizada. A troca da senha é obrigatória no próximo acesso.");
    }
  }
} catch (error) {
  console.error("Operação não concluída. Código:", accountErrorCode(error));
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
