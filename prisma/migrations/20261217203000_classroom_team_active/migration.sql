-- Turmas e equipes passam a ter situação ativa.
-- Não altera idade, não apaga equipe e não redistribui matrícula.
-- A faixa inclusiva das turmas ativas da mesma edição não se sobrepõe.
-- Registro inativo permanece consultável e não recebe matrícula nem atribuição nova.

ALTER TABLE "colonia"."classrooms" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "colonia"."teams" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "colonia"."classrooms"
  ADD CONSTRAINT "classrooms_age_order_check"
  CHECK ("min_age" IS NULL OR "max_age" IS NULL OR "min_age" <= "max_age");

ALTER TABLE "colonia"."classrooms"
  ADD CONSTRAINT "classrooms_capacity_check"
  CHECK ("capacity" >= 1);

CREATE INDEX "classrooms_edition_id_active_idx" ON "colonia"."classrooms"("edition_id", "active");
CREATE INDEX "teams_edition_id_active_idx" ON "colonia"."teams"("edition_id", "active");

CREATE FUNCTION "colonia"."classrooms_reject_age_overlap"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.min_age IS NOT NULL AND NEW.max_age IS NOT NULL AND NEW.min_age > NEW.max_age THEN
    RAISE EXCEPTION 'faixa_etaria_invertida' USING ERRCODE = '23514';
  END IF;
  IF NEW.active AND NEW.min_age IS NOT NULL AND NEW.max_age IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM "colonia"."classrooms" AS outra
      WHERE outra.edition_id = NEW.edition_id
        AND outra.id <> NEW.id
        AND outra.active
        AND outra.min_age IS NOT NULL
        AND outra.max_age IS NOT NULL
        AND int4range(outra.min_age, outra.max_age, '[]') && int4range(NEW.min_age, NEW.max_age, '[]')
    ) THEN
      RAISE EXCEPTION 'faixa_etaria_sobreposta' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "classrooms_reject_age_overlap"
BEFORE INSERT OR UPDATE OF "min_age", "max_age", "active", "edition_id"
ON "colonia"."classrooms"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."classrooms_reject_age_overlap"();

CREATE FUNCTION "colonia"."enrollments_reject_inactive_classroom"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  IF NEW.classroom_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.classroom_id;
  IF destino_ativo IS NOT FALSE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.classroom_id IS DISTINCT FROM OLD.classroom_id THEN
    RAISE EXCEPTION 'matricula_em_turma_inativa' USING ERRCODE = '23514';
  END IF;
  IF NEW.status IN ('CONFIRMED', 'RESERVED')
     AND OLD.status IS DISTINCT FROM NEW.status
     AND OLD.status NOT IN ('CONFIRMED', 'RESERVED') THEN
    RAISE EXCEPTION 'matricula_em_turma_inativa' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "enrollments_reject_inactive_classroom"
BEFORE INSERT OR UPDATE OF "classroom_id", "status"
ON "colonia"."enrollments"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."enrollments_reject_inactive_classroom"();

CREATE FUNCTION "colonia"."assignments_reject_inactive_destination"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.classroom_id IS NOT DISTINCT FROM OLD.classroom_id
     AND NEW.team_id IS NOT DISTINCT FROM OLD.team_id
     AND NOT (NEW.active IS TRUE AND OLD.active IS NOT TRUE) THEN
    RETURN NEW;
  END IF;
  IF NEW.classroom_id IS NOT NULL THEN
    SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.classroom_id;
    IF destino_ativo IS FALSE THEN
      RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.team_id IS NOT NULL THEN
    SELECT "active" INTO destino_ativo FROM "colonia"."teams" WHERE "id" = NEW.team_id;
    IF destino_ativo IS FALSE THEN
      RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "assignments_reject_inactive_destination"
BEFORE INSERT OR UPDATE OF "classroom_id", "team_id", "active"
ON "colonia"."edition_assignments"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."assignments_reject_inactive_destination"();

CREATE TRIGGER "participations_reject_inactive_destination"
BEFORE INSERT OR UPDATE OF "classroom_id", "team_id", "active"
ON "colonia"."participations"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."assignments_reject_inactive_destination"();

CREATE FUNCTION "colonia"."tasks_reject_inactive_target"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.target_classroom_id IS NOT DISTINCT FROM OLD.target_classroom_id
     AND NEW.target_team_id IS NOT DISTINCT FROM OLD.target_team_id THEN
    RETURN NEW;
  END IF;
  IF NEW.target_classroom_id IS NOT NULL THEN
    SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.target_classroom_id;
    IF destino_ativo IS FALSE THEN
      RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.target_team_id IS NOT NULL THEN
    SELECT "active" INTO destino_ativo FROM "colonia"."teams" WHERE "id" = NEW.target_team_id;
    IF destino_ativo IS FALSE THEN
      RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "tasks_reject_inactive_target"
BEFORE INSERT OR UPDATE OF "target_classroom_id", "target_team_id"
ON "colonia"."tasks"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."tasks_reject_inactive_target"();

CREATE FUNCTION "colonia"."activities_reject_inactive_team"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.team_id IS NOT DISTINCT FROM OLD.team_id THEN
    RETURN NEW;
  END IF;
  IF NEW.team_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "active" INTO destino_ativo FROM "colonia"."teams" WHERE "id" = NEW.team_id;
  IF destino_ativo IS FALSE THEN
    RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "activities_reject_inactive_team"
BEFORE INSERT OR UPDATE OF "team_id"
ON "colonia"."activities"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."activities_reject_inactive_team"();

CREATE FUNCTION "colonia"."activity_classrooms_reject_inactive"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.classroom_id;
  IF destino_ativo IS FALSE THEN
    RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "activity_classrooms_reject_inactive"
BEFORE INSERT ON "colonia"."activity_classrooms"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."activity_classrooms_reject_inactive"();

CREATE FUNCTION "colonia"."presentations_reject_inactive_classroom"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  IF NEW.classroom_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.classroom_id IS NOT DISTINCT FROM OLD.classroom_id THEN
    RETURN NEW;
  END IF;
  SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.classroom_id;
  IF destino_ativo IS FALSE THEN
    RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "presentations_reject_inactive_classroom"
BEFORE INSERT OR UPDATE OF "classroom_id"
ON "colonia"."presentation_assignments"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."presentations_reject_inactive_classroom"();

CREATE FUNCTION "colonia"."diary_reject_inactive_classroom"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  destino_ativo boolean;
BEGIN
  SELECT "active" INTO destino_ativo FROM "colonia"."classrooms" WHERE "id" = NEW.classroom_id;
  IF destino_ativo IS FALSE THEN
    RAISE EXCEPTION 'atribuicao_em_destino_inativo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "diary_reject_inactive_classroom"
BEFORE INSERT ON "colonia"."classroom_diary_entries"
FOR EACH ROW
EXECUTE FUNCTION "colonia"."diary_reject_inactive_classroom"();
