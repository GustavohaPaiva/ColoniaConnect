import { expect, test } from "vitest";
import { activitySchema, activityUpdateSchema } from "./index.js";

const base = { title: "Chegada", date: "2027-01-16", startTime: "08:00", endTime: "09:00" };

test("a atividade exige término e aceita descrição vazia", () => {
  expect(activitySchema.parse({ ...base, wholeEdition: true })).toMatchObject({ endTime: "09:00" });
  expect(activityUpdateSchema.parse({ ...base, notes: "  " }).notes).toBe("");
  expect(activityUpdateSchema.parse({ ...base, notes: null })).toMatchObject({ notes: null, endTime: "09:00" });
  expect(activitySchema.parse({ ...base, notes: "No pátio", wholeEdition: true })).toMatchObject({ endTime: "09:00", notes: "No pátio" });
});

test("o servidor recusa término ausente, horário invertido, nome curto e campo desconhecido", () => {
  const semTermino = activityUpdateSchema.safeParse({ title: base.title, date: base.date, startTime: base.startTime });
  const vazio = activityUpdateSchema.safeParse({ ...base, endTime: "" });
  const nulo = activityUpdateSchema.safeParse({ ...base, endTime: null });
  const igual = activityUpdateSchema.safeParse({ ...base, endTime: "08:00" });
  const invertido = activityUpdateSchema.safeParse({ ...base, endTime: "07:00" });
  expect(semTermino.success).toBe(false);
  expect(vazio.success).toBe(false);
  expect(nulo.success).toBe(false);
  expect(igual.success).toBe(false);
  expect(invertido.success).toBe(false);
  if (!semTermino.success) {
    expect(semTermino.error.issues[0]?.message).toBe("Informe o horário de término.");
    expect(semTermino.error.issues[0]?.path[0]).toBe("endTime");
  }
  if (!vazio.success) expect(vazio.error.issues[0]?.message).toBe("Informe o horário de término.");
  if (!nulo.success) expect(nulo.error.issues[0]?.message).toBe("Informe o horário de término.");
  if (!igual.success) expect(igual.error.issues.some((issue) => issue.message === "O horário final precisa ser depois do inicial." && issue.path[0] === "endTime")).toBe(true);
  if (!invertido.success) expect(invertido.error.issues.some((issue) => issue.path[0] === "endTime")).toBe(true);
  expect(activitySchema.safeParse({ ...base, title: "Oi", wholeEdition: true }).success).toBe(false);
  expect(activitySchema.safeParse({ ...base, wholeEdition: true, extra: true }).success).toBe(false);
  expect(activityUpdateSchema.safeParse({ ...base, startTime: "8:00" }).success).toBe(false);
  expect(activityUpdateSchema.safeParse({ ...base, endTime: "9:00" }).success).toBe(false);
});
