import { expect, test } from "vitest";
import { activitySchema, activityUpdateSchema } from "./index.js";

const base = { title: "Chegada", date: "2027-01-16", startTime: "08:00" };

test("a atividade aceita término e descrição vazios", () => {
  expect(activitySchema.parse({ ...base, wholeEdition: true }).endTime).toBeUndefined();
  expect(activityUpdateSchema.parse({ ...base, endTime: "", notes: "  " }).notes).toBe("");
  expect(activityUpdateSchema.parse({ ...base, endTime: null, notes: null })).toMatchObject({ endTime: null, notes: null });
  expect(activitySchema.parse({ ...base, endTime: "09:00", notes: "No pátio", wholeEdition: true })).toMatchObject({ endTime: "09:00", notes: "No pátio" });
});

test("o servidor recusa horário invertido, nome curto e campo desconhecido", () => {
  expect(activityUpdateSchema.safeParse({ ...base, endTime: "07:00" }).success).toBe(false);
  expect(activitySchema.safeParse({ ...base, title: "Oi", wholeEdition: true }).success).toBe(false);
  expect(activitySchema.safeParse({ ...base, wholeEdition: true, extra: true }).success).toBe(false);
  expect(activityUpdateSchema.safeParse({ ...base, startTime: "8:00" }).success).toBe(false);
});
