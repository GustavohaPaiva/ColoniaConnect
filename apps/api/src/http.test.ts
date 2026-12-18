import { activityUpdateSchema } from "@colonia/shared";
import { expect, test } from "vitest";
import type { PrismaClient } from "./generated/client.js";
import { createApp } from "./app.js";
import { acceptsMutationFormat, databaseConstraintMessage, HttpError, readInput } from "./http.js";

const origin = "http://localhost:5173";
const activityUrl = "/api/v1/editions/11111111-1111-4111-8111-111111111111/activities/22222222-2222-4222-8222-222222222222";

test("bodyless DELETE is a valid mutation and other writes still require JSON", () => {
  expect(acceptsMutationFormat("DELETE", undefined)).toBe(true);
  expect(acceptsMutationFormat("DELETE", "")).toBe(true);
  expect(acceptsMutationFormat("DELETE", "application/json")).toBe(true);
  expect(acceptsMutationFormat("DELETE", "application/json; charset=utf-8")).toBe(true);
  expect(acceptsMutationFormat("DELETE", "text/plain")).toBe(false);
  expect(acceptsMutationFormat("POST", undefined)).toBe(false);
  expect(acceptsMutationFormat("PATCH", "application/json")).toBe(true);
  expect(acceptsMutationFormat("PUT", "application/x-www-form-urlencoded")).toBe(false);
});

test("a atividade sem término ou com término anterior ao início é recusada", () => {
  const corpo = { title: "Chegada", date: "2027-01-16", startTime: "08:00" };
  expect(() => readInput(activityUpdateSchema, corpo)).toThrow(HttpError);
  try {
    readInput(activityUpdateSchema, corpo);
  } catch (erro) {
    expect(erro).toMatchObject({ statusCode: 400, message: "Informe o horário de término." });
  }
  expect(() => readInput(activityUpdateSchema, { ...corpo, endTime: null })).toThrow(HttpError);
  expect(() => readInput(activityUpdateSchema, { ...corpo, endTime: "08:00" })).toThrow(/depois do inicial/);
  expect(readInput(activityUpdateSchema, { ...corpo, endTime: "09:30", notes: "  " })).toMatchObject({ endTime: "09:30", notes: "" });
});

test("as restrições de participação viram mensagem da interface", () => {
  expect(databaseConstraintMessage({ message: "participations_one_active_team_coordinator" })).toMatch(/coordenador ativo/);
  expect(databaseConstraintMessage({ message: "participations_volunteer_classroom_key" })).toMatch(/já tem participação/);
  expect(databaseConstraintMessage({ message: "participations_one_destination_check" })).toMatch(/turma ou de uma equipe/);
  expect(databaseConstraintMessage({ message: "financeiro_nao_e_equipe" })).toMatch(/Financeiro/);
  expect(databaseConstraintMessage({ message: "outro" })).toBeNull();
});

test("activity deletion without a body reaches authorization", async () => {
  const db = { session: { findUnique: async () => null } } as unknown as PrismaClient;
  const app = await createApp(db, origin);
  try {
    const removed = await app.inject({ method: "DELETE", url: activityUrl, headers: { origin } });
    expect(removed.statusCode).toBe(401);
    expect(removed.json()).toEqual({ message: "Entre novamente." });

    const typed = await app.inject({
      method: "DELETE",
      url: activityUrl,
      headers: { origin, "content-type": "application/json" },
      payload: {},
    });
    expect(typed.statusCode).toBe(401);

    const foreign = await app.inject({ method: "DELETE", url: activityUrl, headers: { origin: "https://example.invalid" } });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json()).toEqual({ message: "Origem ou formato inválido." });

    const plain = await app.inject({
      method: "DELETE",
      url: activityUrl,
      headers: { origin, "content-type": "text/plain" },
    });
    expect(plain.statusCode).toBe(403);
    expect(plain.json()).toEqual({ message: "Origem ou formato inválido." });

    const post = await app.inject({ method: "POST", url: activityUrl, headers: { origin } });
    expect(post.statusCode).toBe(403);
    expect(post.json()).toEqual({ message: "Origem ou formato inválido." });
  } finally {
    await app.close();
  }
});
