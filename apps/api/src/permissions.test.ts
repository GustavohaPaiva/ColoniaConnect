import { expect, test } from "vitest";
import { hasGrant, legacyGrants } from "@colonia/shared";

const tem = (role: string, permission: Parameters<typeof hasGrant>[1]) => hasGrant(legacyGrants(role), permission);

test("a matriz legada preserva os limites que os testes de rota ainda dependem", () => {
  expect(tem("COORDINATION", "enrollments:manage")).toBe(true);
  expect(tem("COORDINATION", "children:registry")).toBe(true);
  expect(tem("COORDINATION", "children:create")).toBe(true);
  expect(tem("COORDINATION", "accounts:reset")).toBe(true);
  expect(tem("COORDINATION", "restrictions:write")).toBe(true);
  expect(tem("COORDINATION", "volunteers:read")).toBe(true);
  expect(tem("COORDINATION", "editions:read")).toBe(true);
  for (const role of ["CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE"] as const) {
    expect(tem(role, "enrollments:manage")).toBe(false);
    expect(tem(role, "children:registry")).toBe(false);
    expect(tem(role, "accounts:reset")).toBe(false);
    expect(tem(role, "volunteers:read")).toBe(false);
    expect(tem(role, "editions:read")).toBe(false);
  }
  expect(tem("CLASS_COORDINATOR", "schedule:read")).toBe(true);
  expect(tem("CLASS_COORDINATOR", "schedule:create")).toBe(false);
  expect(tem("COORDINATION", "schedule:create")).toBe(true);
  expect(tem("CLASS_COORDINATOR", "diary:create")).toBe(true);
  expect(tem("CLASS_COORDINATOR", "diary:moderate")).toBe(false);
  expect(tem("KITCHEN", "kitchen:read")).toBe(true);
  expect(tem("KITCHEN", "children:read")).toBe(false);
  expect(tem("FINANCE", "finance:reverse")).toBe(true);
  expect(tem("PURCHASING", "finance:reverse")).toBe(false);
  expect(tem("PURCHASING", "purchases:write")).toBe(true);
  expect(tem("RECREATION", "classrooms:read")).toBe(false);
  expect(tem("MONITOR", "attendance:write")).toBe(false);
  expect(legacyGrants("MONITOR")).toHaveLength(2);
});
