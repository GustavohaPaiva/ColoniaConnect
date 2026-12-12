import { expect, test } from "vitest";
import { EDITION_DEFAULT_NAME, buildEditionDraft, editionCreateSchema } from "./index.js";

test("new editions keep the default name and accept a custom name inside 2000–2100", () => {
  expect(editionCreateSchema.parse({ year: 2000 })).toEqual({ year: 2000 });
  expect(editionCreateSchema.parse({ year: 2100 })).toEqual({ year: 2100 });
  expect(editionCreateSchema.safeParse({ year: 1999 }).success).toBe(false);
  expect(editionCreateSchema.safeParse({ year: 2101 }).success).toBe(false);
  expect(editionCreateSchema.safeParse({ year: 2027.5 }).success).toBe(false);
  expect(editionCreateSchema.safeParse({ year: "2027" }).success).toBe(false);
  expect(editionCreateSchema.parse({ year: 2027, name: "  Outro nome  " })).toEqual({ year: 2027, name: "Outro nome" });
  expect(editionCreateSchema.safeParse({ year: 2027, name: "Oi" }).success).toBe(false);
  expect(buildEditionDraft(2028)).toEqual({
    name: EDITION_DEFAULT_NAME,
    year: 2028,
    startDate: "2028-01-01",
    endDate: "2028-12-31",
    ageReferenceDate: "2028-01-09",
  });
  expect(buildEditionDraft(2027, "Outro nome")).toMatchObject({ name: "Outro nome", year: 2027, ageReferenceDate: "2027-01-09" });
  expect(() => buildEditionDraft(1999)).toThrow();
  expect(() => buildEditionDraft(2101)).toThrow();
});
