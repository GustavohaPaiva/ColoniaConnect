-- Observações e ocorrências da ficha do voluntário.
-- Os dois tipos compartilham a tabela e permanecem separados na leitura e na autorização.
-- Não há exclusão física: o gatilho recusa DELETE e as revisões preservam cada versão.

CREATE TYPE "colonia"."VolunteerNoteKind" AS ENUM ('OBSERVATION', 'OCCURRENCE');

CREATE TYPE "colonia"."VolunteerNoteRevisionAction" AS ENUM ('CREATED', 'EDITED');

CREATE TABLE "colonia"."volunteer_notes" (
    "id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "kind" "colonia"."VolunteerNoteKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "volunteer_notes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "colonia"."volunteer_note_revisions" (
    "id" UUID NOT NULL,
    "note_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" "colonia"."VolunteerNoteRevisionAction" NOT NULL,
    "kind" "colonia"."VolunteerNoteKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "volunteer_note_revisions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "volunteer_notes_history_idx" ON "colonia"."volunteer_notes"("volunteer_id", "kind", "created_at");

CREATE INDEX "volunteer_notes_edition_idx" ON "colonia"."volunteer_notes"("edition_id", "volunteer_id", "kind");

CREATE INDEX "volunteer_notes_author_idx" ON "colonia"."volunteer_notes"("created_by");

CREATE INDEX "volunteer_note_revisions_note_idx" ON "colonia"."volunteer_note_revisions"("note_id", "created_at");

CREATE INDEX "volunteer_note_revisions_actor_idx" ON "colonia"."volunteer_note_revisions"("actor_id");

ALTER TABLE "colonia"."volunteer_notes" ADD CONSTRAINT "volunteer_notes_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."volunteer_notes" ADD CONSTRAINT "volunteer_notes_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."volunteer_notes" ADD CONSTRAINT "volunteer_notes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."volunteer_note_revisions" ADD CONSTRAINT "volunteer_note_revisions_note_id_fkey" FOREIGN KEY ("note_id") REFERENCES "colonia"."volunteer_notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."volunteer_note_revisions" ADD CONSTRAINT "volunteer_note_revisions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "colonia"."volunteer_notes_reject_delete"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Registros históricos de voluntário não podem ser excluídos.';
END;
$$;

CREATE TRIGGER "volunteer_notes_reject_delete"
BEFORE DELETE ON "colonia"."volunteer_notes"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."volunteer_notes_reject_delete"();

CREATE TRIGGER "volunteer_note_revisions_reject_delete"
BEFORE DELETE ON "colonia"."volunteer_note_revisions"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."volunteer_notes_reject_delete"();
