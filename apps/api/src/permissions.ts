import type { Role } from "./generated/enums.js";

const permissions = {
  COORDINATION: [
    "classrooms:read", "classrooms:write", "children:read", "children:registry", "children:write", "enrollments:read", "enrollments:manage",
    "attendance:read", "attendance:write", "attendance:reopen", "staff:read", "staff:write", "visitors:write",
    "kitchen:read", "menu:write", "restrictions:write", "occurrences:read", "occurrences:write",
    "schedule:read", "schedule:write", "presentations:read", "presentations:write", "tasks:read", "tasks:write", "tasks:approve",
    "finance:read", "finance:write", "finance:reverse", "purchases:read", "purchases:write",
    "sponsors:read", "sponsors:write", "people:read", "people:write", "volunteers:read", "volunteers:write", "accounts:reset",
    "edition:close", "edition:read-closed", "editions:manage", "diary:read", "diary:write",
  ],
  CLASS_COORDINATOR: [
    "classrooms:read", "children:read", "enrollments:read",
    "attendance:read", "attendance:write", "attendance:reopen", "staff:read", "staff:write",
    "occurrences:read", "occurrences:write", "schedule:read", "presentations:read", "tasks:read", "tasks:write",
    "diary:read", "diary:write",
  ],
  KITCHEN: ["kitchen:read", "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  PURCHASING: ["purchases:read", "purchases:write", "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  RECREATION: ["schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write"],
  FINANCE: [
    "finance:read", "finance:write", "finance:reverse", "purchases:read", "sponsors:read",
    "schedule:read", "presentations:read", "tasks:read", "tasks:write", "staff:read", "staff:write",
  ],
  REGISTRATION: ["schedule:read", "presentations:read"],
  MONITOR: ["schedule:read", "presentations:read"],
} as const satisfies Record<Role, readonly string[]>;

export type Permission = (typeof permissions)[Role][number];

export function permits(role: Role, permission: Permission) {
  const allowed: readonly Permission[] = permissions[role];
  return allowed.includes(permission);
}

export function permissionsOf(role: Role): readonly Permission[] {
  return permissions[role];
}
