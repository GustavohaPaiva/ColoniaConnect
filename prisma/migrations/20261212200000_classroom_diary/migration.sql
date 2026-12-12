-- Diário da turma: vários relatos por dia oficial, com cada versão preservada.
-- A data do relato é o dia da colônia. O instante do cadastro fica em created_at.
-- Não há exclusão física: a retirada preenche withdrawn_at e acrescenta uma revisão.

CREATE TYPE "colonia"."DiaryKind" AS ENUM ('ACTIVITY', 'OBSERVATION', 'HAPPENING');

CREATE TYPE "colonia"."DiaryRevisionAction" AS ENUM ('CREATED', 'EDITED', 'WITHDRAWN');

CREATE TABLE "colonia"."classroom_diary_entries" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "colonia"."DiaryKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "withdrawn_at" TIMESTAMPTZ,
    "withdrawn_by" UUID,

    CONSTRAINT "classroom_diary_entries_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "colonia"."classroom_diary_revisions" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" "colonia"."DiaryRevisionAction" NOT NULL,
    "kind" "colonia"."DiaryKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "classroom_diary_revisions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "diary_entries_day_idx" ON "colonia"."classroom_diary_entries"("edition_id", "classroom_id", "date", "created_at");

CREATE INDEX "diary_entries_author_idx" ON "colonia"."classroom_diary_entries"("created_by");

CREATE INDEX "diary_entries_withdrawn_by_idx" ON "colonia"."classroom_diary_entries"("withdrawn_by");

CREATE INDEX "diary_revisions_entry_idx" ON "colonia"."classroom_diary_revisions"("entry_id", "created_at");

CREATE INDEX "diary_revisions_actor_idx" ON "colonia"."classroom_diary_revisions"("actor_id");

ALTER TABLE "colonia"."classroom_diary_entries" ADD CONSTRAINT "classroom_diary_entries_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."classroom_diary_entries" ADD CONSTRAINT "classroom_diary_entries_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."classroom_diary_entries" ADD CONSTRAINT "classroom_diary_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."classroom_diary_entries" ADD CONSTRAINT "classroom_diary_entries_withdrawn_by_fkey" FOREIGN KEY ("withdrawn_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."classroom_diary_revisions" ADD CONSTRAINT "classroom_diary_revisions_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "colonia"."classroom_diary_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."classroom_diary_revisions" ADD CONSTRAINT "classroom_diary_revisions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
