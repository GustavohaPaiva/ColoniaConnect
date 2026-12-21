-- Completa as chaves estrangeiras do histórico de presença da equipe.
-- A tabela já existia com índice, mas sem vínculo com edição e voluntário.

ALTER TABLE "colonia"."staff_attendance_changes"
  ADD CONSTRAINT "staff_attendance_changes_edition_id_fkey"
  FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "colonia"."staff_attendance_changes"
  ADD CONSTRAINT "staff_attendance_changes_volunteer_id_fkey"
  FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
