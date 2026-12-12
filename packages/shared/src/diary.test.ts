import { expect, test } from "vitest";
import { diaryEntrySchema, diaryEntryUpdateSchema } from "./index.js";

const relato = {
  date: "2027-01-09",
  kind: "ACTIVITY" as const,
  title: "Roda-gigante",
  body: "A turma foi até a roda-gigante depois do lanche.",
};

test("a diary entry keeps the colony day and trims the text", () => {
  expect(diaryEntrySchema.parse({ ...relato, title: "  Roda-gigante  ", body: "  A turma foi até a roda-gigante depois do lanche.  " })).toEqual(relato);
});

test("updating a diary entry cannot move it to another day", () => {
  expect(diaryEntryUpdateSchema.safeParse({ ...relato, title: "Novo título" }).success).toBe(false);
  expect(diaryEntryUpdateSchema.parse({ kind: "OBSERVATION", title: "Observação da tarde", body: "O grupo voltou junto, sem atraso." })).toEqual({
    kind: "OBSERVATION",
    title: "Observação da tarde",
    body: "O grupo voltou junto, sem atraso.",
  });
});

test("a diary entry accepts a short note and rejects an empty one", () => {
  expect(diaryEntrySchema.safeParse({ ...relato, title: "oi", body: "oi" }).success).toBe(true);
  expect(diaryEntrySchema.safeParse({ ...relato, body: "   " }).success).toBe(false);
  expect(diaryEntrySchema.safeParse({ ...relato, title: "   " }).success).toBe(false);
  expect(diaryEntrySchema.safeParse({ ...relato, kind: "NOTE" }).success).toBe(false);
});
