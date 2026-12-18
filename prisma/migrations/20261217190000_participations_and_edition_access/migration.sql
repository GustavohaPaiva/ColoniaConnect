-- Participação e acesso por edição.
-- O vínculo antigo permanece. Esta cópia não grava concessão, não apaga conta,
-- não altera turma, equipe, presença nem auditoria.
-- A coordenação geral vira acesso da edição e não vira participação.
-- Financeiro continua módulo: a equipe com esse nome não recebe participação.
-- Rodar de novo o bloco marcado não duplica linha e não reativa acesso revogado.
-- Se houver dois coordenadores ativos no mesmo destino, a migração inteira para.

CREATE TYPE "colonia"."ParticipationFunction" AS ENUM ('COORDINATOR', 'SUPPORT', 'MONITOR', 'VOLUNTEER');

CREATE TYPE "colonia"."EditionAccessKind" AS ENUM ('OPERATIONAL', 'COORDINATION');

CREATE TABLE "colonia"."participations" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "participation_function" "colonia"."ParticipationFunction" NOT NULL,
    "classroom_id" UUID,
    "team_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "participations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "colonia"."edition_access" (
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "kind" "colonia"."EditionAccessKind" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "granted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "edition_access_pkey" PRIMARY KEY ("edition_id", "volunteer_id")
);

CREATE INDEX "participations_edition_id_volunteer_id_idx" ON "colonia"."participations"("edition_id", "volunteer_id");
CREATE INDEX "participations_volunteer_id_idx" ON "colonia"."participations"("volunteer_id");
CREATE INDEX "participations_edition_id_classroom_id_idx" ON "colonia"."participations"("edition_id", "classroom_id");
CREATE INDEX "participations_edition_id_team_id_idx" ON "colonia"."participations"("edition_id", "team_id");
CREATE INDEX "edition_access_volunteer_id_active_idx" ON "colonia"."edition_access"("volunteer_id", "active");

CREATE UNIQUE INDEX "participations_volunteer_classroom_key"
  ON "colonia"."participations" ("edition_id", "volunteer_id", "classroom_id")
  WHERE "classroom_id" IS NOT NULL;

CREATE UNIQUE INDEX "participations_volunteer_team_key"
  ON "colonia"."participations" ("edition_id", "volunteer_id", "team_id")
  WHERE "team_id" IS NOT NULL;

CREATE UNIQUE INDEX "participations_one_active_classroom_coordinator"
  ON "colonia"."participations" ("classroom_id")
  WHERE "participation_function" = 'COORDINATOR' AND "active" AND "classroom_id" IS NOT NULL;

CREATE UNIQUE INDEX "participations_one_active_team_coordinator"
  ON "colonia"."participations" ("team_id")
  WHERE "participation_function" = 'COORDINATOR' AND "active" AND "team_id" IS NOT NULL;

ALTER TABLE "colonia"."participations" ADD CONSTRAINT "participations_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."participations" ADD CONSTRAINT "participations_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."participations" ADD CONSTRAINT "participations_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."participations" ADD CONSTRAINT "participations_edition_id_team_id_fkey" FOREIGN KEY ("edition_id", "team_id") REFERENCES "colonia"."teams"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_access" ADD CONSTRAINT "edition_access_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "colonia"."edition_access" ADD CONSTRAINT "edition_access_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."participations" ADD CONSTRAINT "participations_one_destination_check"
  CHECK (num_nonnulls("classroom_id", "team_id") = 1);

ALTER TABLE "colonia"."edition_access" ADD CONSTRAINT "edition_access_revocation_check"
  CHECK (("active" AND "revoked_at" IS NULL) OR (NOT "active" AND "revoked_at" IS NOT NULL));

CREATE FUNCTION "colonia"."participations_reject_finance_team"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = colonia, pg_temp
AS $$
BEGIN
  IF NEW.team_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM colonia.teams
    WHERE id = NEW.team_id
      AND edition_id = NEW.edition_id
      AND lower(btrim(name)) = 'financeiro'
  ) THEN
    RAISE EXCEPTION 'financeiro_nao_e_equipe'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "participations_reject_finance_team"
BEFORE INSERT OR UPDATE OF "team_id", "edition_id"
ON "colonia"."participations"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."participations_reject_finance_team"();

REVOKE ALL ON TABLE "colonia"."participations" FROM PUBLIC;
REVOKE ALL ON TABLE "colonia"."edition_access" FROM PUBLIC;
REVOKE ALL ON FUNCTION "colonia"."participations_reject_finance_team"() FROM PUBLIC;

DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE colonia.participations, colonia.edition_access FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON FUNCTION colonia.participations_reject_finance_team() FROM %I', role_name);
    END IF;
  END LOOP;
END $$;

-- copia-vinculos:inicio
INSERT INTO "colonia"."edition_access" (
  "edition_id", "volunteer_id", "kind", "active", "granted_at", "revoked_at"
)
SELECT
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
);

CREATE TEMP TABLE "mapped_participation" (
  "edition_id" UUID NOT NULL,
  "volunteer_id" UUID NOT NULL,
  "participation_function" TEXT NOT NULL,
  "classroom_id" UUID,
  "team_id" UUID,
  "active" BOOLEAN NOT NULL
) ON COMMIT DROP;

INSERT INTO "mapped_participation" ("edition_id", "volunteer_id", "participation_function", "classroom_id", "team_id", "active")
SELECT assignment."edition_id", assignment."volunteer_id", 'COORDINATOR', assignment."classroom_id", NULL::uuid, assignment."active"
FROM "colonia"."edition_assignments" AS assignment
WHERE assignment."role"::text = 'CLASS_COORDINATOR'
  AND assignment."classroom_id" IS NOT NULL
UNION ALL
SELECT assignment."edition_id", assignment."volunteer_id", 'COORDINATOR', NULL::uuid, assignment."team_id", assignment."active"
FROM "colonia"."edition_assignments" AS assignment
JOIN "colonia"."teams" AS team
  ON team."id" = assignment."team_id" AND team."edition_id" = assignment."edition_id"
WHERE assignment."role"::text IN ('KITCHEN', 'PURCHASING', 'RECREATION')
  AND lower(btrim(coalesce(team."name", ''))) <> 'financeiro'
UNION ALL
SELECT assignment."edition_id", assignment."volunteer_id", 'MONITOR', assignment."classroom_id", NULL::uuid, assignment."active"
FROM "colonia"."edition_assignments" AS assignment
WHERE assignment."role"::text = 'MONITOR'
  AND assignment."classroom_id" IS NOT NULL
UNION ALL
SELECT assignment."edition_id", assignment."volunteer_id", 'MONITOR', NULL::uuid, assignment."team_id", assignment."active"
FROM "colonia"."edition_assignments" AS assignment
JOIN "colonia"."teams" AS team
  ON team."id" = assignment."team_id" AND team."edition_id" = assignment."edition_id"
WHERE assignment."role"::text = 'MONITOR'
  AND lower(btrim(coalesce(team."name", ''))) <> 'financeiro';

DO $$
DECLARE
  duplicates integer;
BEGIN
  SELECT count(*)::int INTO duplicates FROM (
    SELECT "classroom_id"
    FROM "mapped_participation"
    WHERE "participation_function" = 'COORDINATOR' AND "active" AND "classroom_id" IS NOT NULL
    GROUP BY "classroom_id"
    HAVING count(*) > 1
    UNION ALL
    SELECT "team_id"
    FROM "mapped_participation"
    WHERE "participation_function" = 'COORDINATOR' AND "active" AND "team_id" IS NOT NULL
    GROUP BY "team_id"
    HAVING count(*) > 1
  ) AS conflict;
  IF duplicates > 0 THEN
    RAISE EXCEPTION 'participacao_coordenador_duplicado';
  END IF;
END $$;

INSERT INTO "colonia"."participations" (
  "id", "edition_id", "volunteer_id", "participation_function", "classroom_id", "team_id", "active", "created_at"
)
SELECT
  gen_random_uuid(),
  mapped."edition_id",
  mapped."volunteer_id",
  mapped."participation_function"::"colonia"."ParticipationFunction",
  mapped."classroom_id",
  mapped."team_id",
  mapped."active",
  CURRENT_TIMESTAMP
FROM "mapped_participation" AS mapped
WHERE NOT EXISTS (
  SELECT 1
  FROM "colonia"."participations" AS existing
  WHERE existing."edition_id" = mapped."edition_id"
    AND existing."volunteer_id" = mapped."volunteer_id"
    AND existing."classroom_id" IS NOT DISTINCT FROM mapped."classroom_id"
    AND existing."team_id" IS NOT DISTINCT FROM mapped."team_id"
);
-- copia-vinculos:fim
