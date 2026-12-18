-- A autorização operacional passa a depender só de edition_access e edition_permissions.
-- Esta cópia pega vínculos legítimos que ainda não têm linha de acesso.
-- Não altera linha existente: acesso revogado permanece revogado.
-- A matriz antiga só entra para o par recém-criado que ainda não tem nenhuma permissão.
-- A coordenação geral fica na conta e não é apagada quando a edição encerra.

ALTER TABLE "colonia"."users"
  ADD COLUMN IF NOT EXISTS "general_coordination" BOOLEAN NOT NULL DEFAULT false;

-- copia-acesso-oficial:inicio
WITH novos AS (
  INSERT INTO "colonia"."edition_access" (
    "edition_id", "volunteer_id", "kind", "active", "granted_at", "revoked_at"
  )
  SELECT DISTINCT ON (assignment."edition_id", assignment."volunteer_id")
    assignment."edition_id",
    assignment."volunteer_id",
    CASE WHEN assignment."role"::text = 'COORDINATION' THEN 'COORDINATION' ELSE 'OPERATIONAL' END::"colonia"."EditionAccessKind",
    assignment."active",
    CURRENT_TIMESTAMP,
    CASE WHEN assignment."active" THEN NULL ELSE CURRENT_TIMESTAMP END
  FROM "colonia"."edition_assignments" AS assignment
  LEFT JOIN "colonia"."users" AS account ON account."volunteer_id" = assignment."volunteer_id"
  WHERE (
    assignment."role"::text IN ('COORDINATION', 'CLASS_COORDINATOR', 'KITCHEN', 'PURCHASING', 'RECREATION', 'FINANCE')
    OR account."id" IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "colonia"."edition_access" AS existing
    WHERE existing."edition_id" = assignment."edition_id"
      AND existing."volunteer_id" = assignment."volunteer_id"
  )
  ORDER BY assignment."edition_id", assignment."volunteer_id",
    CASE
      WHEN assignment."role"::text = 'COORDINATION' AND assignment."active" THEN 0
      WHEN assignment."active" THEN 1
      ELSE 2
    END
  RETURNING "edition_id", "volunteer_id"
)
INSERT INTO "colonia"."edition_permissions" (
  "id", "edition_id", "volunteer_id", "permission", "scope_kind", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(),
  novos."edition_id",
  novos."volunteer_id",
  grant_row.permission,
  grant_row.scope_kind::"colonia"."PermissionScopeKind",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM novos
JOIN "colonia"."edition_assignments" AS assignment
  ON assignment."edition_id" = novos."edition_id"
 AND assignment."volunteer_id" = novos."volunteer_id"
JOIN (VALUES
  ('CLASS_COORDINATOR', 'classrooms:read', 'OWN'),
  ('CLASS_COORDINATOR', 'children:read', 'OWN'),
  ('CLASS_COORDINATOR', 'enrollments:read', 'OWN'),
  ('CLASS_COORDINATOR', 'enrollments:export', 'OWN'),
  ('CLASS_COORDINATOR', 'attendance:read', 'OWN'),
  ('CLASS_COORDINATOR', 'attendance:export', 'OWN'),
  ('CLASS_COORDINATOR', 'attendance:write', 'OWN'),
  ('CLASS_COORDINATOR', 'attendance:close', 'OWN'),
  ('CLASS_COORDINATOR', 'attendance:reopen', 'OWN'),
  ('CLASS_COORDINATOR', 'staff:read', 'OWN'),
  ('CLASS_COORDINATOR', 'staff:write', 'OWN'),
  ('CLASS_COORDINATOR', 'occurrences:read', 'OWN'),
  ('CLASS_COORDINATOR', 'occurrences:write', 'OWN'),
  ('CLASS_COORDINATOR', 'occurrences:edit', 'OWN'),
  ('CLASS_COORDINATOR', 'schedule:read', 'OWN'),
  ('CLASS_COORDINATOR', 'presentations:read', 'ALL'),
  ('CLASS_COORDINATOR', 'tasks:read', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:export', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:write', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:complete', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:reopen', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:cancel', 'OWN'),
  ('CLASS_COORDINATOR', 'tasks:assign', 'OWN'),
  ('CLASS_COORDINATOR', 'diary:read', 'OWN'),
  ('CLASS_COORDINATOR', 'diary:create', 'OWN'),
  ('CLASS_COORDINATOR', 'diary:edit', 'OWN'),
  ('CLASS_COORDINATOR', 'diary:delete', 'OWN'),
  ('KITCHEN', 'kitchen:read', 'ALL'),
  ('KITCHEN', 'kitchen:export', 'ALL'),
  ('KITCHEN', 'schedule:read', 'OWN'),
  ('KITCHEN', 'presentations:read', 'ALL'),
  ('KITCHEN', 'tasks:read', 'OWN'),
  ('KITCHEN', 'tasks:export', 'OWN'),
  ('KITCHEN', 'tasks:write', 'OWN'),
  ('KITCHEN', 'tasks:complete', 'OWN'),
  ('KITCHEN', 'tasks:reopen', 'OWN'),
  ('KITCHEN', 'tasks:cancel', 'OWN'),
  ('KITCHEN', 'tasks:assign', 'OWN'),
  ('KITCHEN', 'staff:read', 'OWN'),
  ('KITCHEN', 'staff:write', 'OWN'),
  ('PURCHASING', 'purchases:read', 'ALL'),
  ('PURCHASING', 'purchases:write', 'ALL'),
  ('PURCHASING', 'schedule:read', 'OWN'),
  ('PURCHASING', 'presentations:read', 'ALL'),
  ('PURCHASING', 'tasks:read', 'OWN'),
  ('PURCHASING', 'tasks:export', 'OWN'),
  ('PURCHASING', 'tasks:write', 'OWN'),
  ('PURCHASING', 'tasks:complete', 'OWN'),
  ('PURCHASING', 'tasks:reopen', 'OWN'),
  ('PURCHASING', 'tasks:cancel', 'OWN'),
  ('PURCHASING', 'tasks:assign', 'OWN'),
  ('PURCHASING', 'staff:read', 'OWN'),
  ('PURCHASING', 'staff:write', 'OWN'),
  ('RECREATION', 'schedule:read', 'OWN'),
  ('RECREATION', 'presentations:read', 'ALL'),
  ('RECREATION', 'tasks:read', 'OWN'),
  ('RECREATION', 'tasks:export', 'OWN'),
  ('RECREATION', 'tasks:write', 'OWN'),
  ('RECREATION', 'tasks:complete', 'OWN'),
  ('RECREATION', 'tasks:reopen', 'OWN'),
  ('RECREATION', 'tasks:cancel', 'OWN'),
  ('RECREATION', 'tasks:assign', 'OWN'),
  ('RECREATION', 'staff:read', 'OWN'),
  ('RECREATION', 'staff:write', 'OWN'),
  ('FINANCE', 'finance:read', 'ALL'),
  ('FINANCE', 'finance:export', 'ALL'),
  ('FINANCE', 'finance:write', 'ALL'),
  ('FINANCE', 'finance:reverse', 'ALL'),
  ('FINANCE', 'purchases:read', 'ALL'),
  ('FINANCE', 'sponsors:read', 'ALL'),
  ('FINANCE', 'schedule:read', 'OWN'),
  ('FINANCE', 'presentations:read', 'ALL'),
  ('FINANCE', 'tasks:read', 'OWN'),
  ('FINANCE', 'tasks:export', 'OWN'),
  ('FINANCE', 'tasks:write', 'OWN'),
  ('FINANCE', 'tasks:complete', 'OWN'),
  ('FINANCE', 'tasks:reopen', 'OWN'),
  ('FINANCE', 'tasks:cancel', 'OWN'),
  ('FINANCE', 'tasks:assign', 'OWN'),
  ('FINANCE', 'staff:read', 'OWN'),
  ('FINANCE', 'staff:write', 'OWN'),
  ('REGISTRATION', 'schedule:read', 'OWN'),
  ('REGISTRATION', 'presentations:read', 'ALL'),
  ('MONITOR', 'schedule:read', 'OWN'),
  ('MONITOR', 'presentations:read', 'ALL')
) AS grant_row(role, permission, scope_kind) ON assignment."role"::text = grant_row.role
WHERE assignment."role"::text <> 'COORDINATION'
AND NOT EXISTS (
  SELECT 1
  FROM "colonia"."edition_permissions" AS existing
  WHERE existing."edition_id" = novos."edition_id"
    AND existing."volunteer_id" = novos."volunteer_id"
)
ON CONFLICT ("edition_id", "volunteer_id", "permission") DO NOTHING;

UPDATE "colonia"."users" AS account
SET "general_coordination" = true
WHERE account."active" = true
AND EXISTS (
  SELECT 1
  FROM "colonia"."edition_access" AS access
  WHERE access."volunteer_id" = account."volunteer_id"
    AND access."kind" = 'COORDINATION'
    AND access."active" = true
);
-- copia-acesso-oficial:fim
