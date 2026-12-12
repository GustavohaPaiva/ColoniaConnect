-- Responsáveis de música, teatro e orações, isolados por edição.
-- A forma (turma obrigatória em música e teatro; momento e um único responsável na oração)
-- fica no banco. Não há índice único de dia ou momento: o mesmo dia pode ter várias turmas
-- e o mesmo momento pode ter mais de um responsável. A aplicação só recusa a cópia exata.

CREATE TYPE "colonia"."PresentationKind" AS ENUM ('MUSIC', 'THEATER', 'PRAYER');

CREATE TYPE "colonia"."PrayerMoment" AS ENUM ('OPENING', 'BREAKFAST', 'LUNCH', 'AFTERNOON_SNACK');

CREATE TABLE "colonia"."presentation_assignments" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "colonia"."PresentationKind" NOT NULL,
    "prayer_moment" "colonia"."PrayerMoment",
    "classroom_id" UUID,
    "free_responsible" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "presentation_assignments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "presentation_assignments_shape_check" CHECK (
        (
            "kind" IN ('MUSIC', 'THEATER')
            AND "prayer_moment" IS NULL
            AND "classroom_id" IS NOT NULL
            AND "free_responsible" IS NULL
        )
        OR (
            "kind" = 'PRAYER'
            AND "prayer_moment" IS NOT NULL
            AND (
                ("classroom_id" IS NOT NULL AND "free_responsible" IS NULL)
                OR (
                    "classroom_id" IS NULL
                    AND "free_responsible" IS NOT NULL
                    AND char_length(btrim("free_responsible")) BETWEEN 2 AND 160
                )
            )
        )
    )
);

CREATE INDEX "presentation_assignments_edition_id_date_idx" ON "colonia"."presentation_assignments"("edition_id", "date");

CREATE INDEX "presentation_assignments_edition_id_classroom_id_idx" ON "colonia"."presentation_assignments"("edition_id", "classroom_id");

CREATE INDEX "presentation_assignments_created_by_idx" ON "colonia"."presentation_assignments"("created_by");

ALTER TABLE "colonia"."presentation_assignments" ADD CONSTRAINT "presentation_assignments_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."presentation_assignments" ADD CONSTRAINT "presentation_assignments_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."presentation_assignments" ADD CONSTRAINT "presentation_assignments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
