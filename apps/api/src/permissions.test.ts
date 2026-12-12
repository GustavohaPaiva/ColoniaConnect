import { expect, test } from "vitest";
import { permits } from "./permissions.js";

test("only general coordination manages enrollments, accounts and catalog", () => {
  expect(permits("COORDINATION", "enrollments:manage")).toBe(true);
  expect(permits("COORDINATION", "children:registry")).toBe(true);
  expect(permits("COORDINATION", "children:write")).toBe(true);
  expect(permits("COORDINATION", "accounts:reset")).toBe(true);
  expect(permits("COORDINATION", "restrictions:write")).toBe(true);
  expect(permits("COORDINATION", "volunteers:read")).toBe(true);
  expect(permits("COORDINATION", "volunteers:write")).toBe(true);
  expect(permits("COORDINATION", "editions:manage")).toBe(true);
  for (const role of ["REGISTRATION", "CLASS_COORDINATOR", "RECREATION", "KITCHEN", "PURCHASING", "FINANCE", "MONITOR"] as const) {
    expect(permits(role, "enrollments:manage")).toBe(false);
    expect(permits(role, "children:registry")).toBe(false);
    expect(permits(role, "children:write")).toBe(false);
    expect(permits(role, "accounts:reset")).toBe(false);
    expect(permits(role, "volunteers:read")).toBe(false);
    expect(permits(role, "volunteers:write")).toBe(false);
    expect(permits(role, "editions:manage")).toBe(false);
  }
});

test("only general coordination changes the colony schedule", () => {
  const roles = ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE", "REGISTRATION", "MONITOR"] as const;
  for (const role of roles) {
    expect(permits(role, "schedule:read")).toBe(true);
    expect(permits(role, "schedule:write")).toBe(role === "COORDINATION");
    expect(permits(role, "presentations:read")).toBe(true);
    expect(permits(role, "presentations:write")).toBe(role === "COORDINATION");
  }
});

test("the classroom diary stays with coordination and the class coordinator", () => {
  const roles = ["COORDINATION", "CLASS_COORDINATOR", "KITCHEN", "PURCHASING", "RECREATION", "FINANCE", "REGISTRATION", "MONITOR"] as const;
  for (const role of roles) {
    const permitido = role === "COORDINATION" || role === "CLASS_COORDINATOR";
    expect(permits(role, "diary:read")).toBe(permitido);
    expect(permits(role, "diary:write")).toBe(permitido);
  }
});

test("classroom, kitchen and finance access stay inside their functions", () => {
  expect(permits("CLASS_COORDINATOR", "children:read")).toBe(true);
  expect(permits("CLASS_COORDINATOR", "finance:read")).toBe(false);
  expect(permits("KITCHEN", "kitchen:read")).toBe(true);
  expect(permits("KITCHEN", "children:read")).toBe(false);
  expect(permits("KITCHEN", "occurrences:read")).toBe(false);
  expect(permits("FINANCE", "finance:reverse")).toBe(true);
  expect(permits("PURCHASING", "finance:reverse")).toBe(false);
  expect(permits("PURCHASING", "purchases:write")).toBe(true);
  expect(permits("RECREATION", "classrooms:read")).toBe(false);
  expect(permits("MONITOR", "attendance:write")).toBe(false);
  expect(permits("REGISTRATION", "enrollments:read")).toBe(false);
});
