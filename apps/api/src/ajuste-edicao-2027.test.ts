import { expect, test } from "vitest";
import { aplicarAjusteEdicao2027 } from "./ajuste-edicao-2027.js";

test("o ajuste de 2027 recusa um Postgres que não está em loopback antes de gravar", async () => {
  let consultas = 0;
  await expect(aplicarAjusteEdicao2027({
    query: async (text) => {
      consultas += 1;
      if (text.includes("inet_server_addr")) return { rows: [{ host: "18.230.0.1" }] };
      throw new Error("gravação indevida");
    },
  })).rejects.toThrow(/local/);
  expect(consultas).toBe(1);
});
