-- Permissões individuais por edição. O cargo continua identificando a função.
-- A coordenação geral não recebe linhas: o acesso completo é calculado pelo cargo.
-- Os demais vínculos ativos ou históricos copiam a matriz anterior, com a abrangência
-- da própria turma ou equipe, ou da edição inteira quando a ação não recorta dados.
-- A cópia ignora quem já tem qualquer concessão. O Prisma executa este arquivo uma vez;
-- não rode o INSERT de novo depois de gravar ou revogar acessos.

CREATE TYPE "colonia"."PermissionScopeKind" AS ENUM ('OWN', 'CLASSROOMS', 'TEAMS', 'ALL');

CREATE TABLE "colonia"."edition_permissions" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "permission" TEXT NOT NULL,
    "scope_kind" "colonia"."PermissionScopeKind" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,

    CONSTRAINT "edition_permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "colonia"."edition_permission_classrooms" (
    "permission_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,

    CONSTRAINT "edition_permission_classrooms_pkey" PRIMARY KEY ("permission_id", "classroom_id")
);

CREATE TABLE "colonia"."edition_permission_teams" (
    "permission_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,

    CONSTRAINT "edition_permission_teams_pkey" PRIMARY KEY ("permission_id", "team_id")
);

CREATE UNIQUE INDEX "edition_permissions_edition_id_volunteer_id_permission_key" ON "colonia"."edition_permissions"("edition_id", "volunteer_id", "permission");
CREATE INDEX "edition_permissions_volunteer_id_idx" ON "colonia"."edition_permissions"("volunteer_id");
CREATE INDEX "edition_permissions_edition_id_permission_idx" ON "colonia"."edition_permissions"("edition_id", "permission");
CREATE INDEX "edition_permissions_updated_by_idx" ON "colonia"."edition_permissions"("updated_by");
CREATE INDEX "edition_permission_classrooms_classroom_id_idx" ON "colonia"."edition_permission_classrooms"("classroom_id");
CREATE INDEX "edition_permission_teams_team_id_idx" ON "colonia"."edition_permission_teams"("team_id");

ALTER TABLE "colonia"."edition_permissions" ADD CONSTRAINT "edition_permissions_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permissions" ADD CONSTRAINT "edition_permissions_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permissions" ADD CONSTRAINT "edition_permissions_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permission_classrooms" ADD CONSTRAINT "edition_permission_classrooms_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "colonia"."edition_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permission_classrooms" ADD CONSTRAINT "edition_permission_classrooms_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "colonia"."classrooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permission_teams" ADD CONSTRAINT "edition_permission_teams_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "colonia"."edition_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_permission_teams" ADD CONSTRAINT "edition_permission_teams_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "colonia"."teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."edition_permissions" ADD CONSTRAINT "edition_permissions_permission_check" CHECK (char_length("permission") BETWEEN 3 AND 80);

ALTER TABLE "colonia"."audit_logs" ADD COLUMN "details" JSONB;

INSERT INTO "colonia"."edition_permissions" ("id", "edition_id", "volunteer_id", "permission", "scope_kind", "created_at", "updated_at")
SELECT gen_random_uuid(), assignment.edition_id, assignment.volunteer_id, grant_row.permission, grant_row.scope_kind::"colonia"."PermissionScopeKind", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "colonia"."edition_assignments" AS assignment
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
) AS grant_row(role, permission, scope_kind) ON assignment.role::text = grant_row.role
WHERE NOT EXISTS (
  SELECT 1 FROM "colonia"."edition_permissions" AS existing
  WHERE existing."edition_id" = assignment."edition_id"
    AND existing."volunteer_id" = assignment."volunteer_id"
)
ON CONFLICT ("edition_id", "volunteer_id", "permission") DO NOTHING;
