BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "colonia";

-- CreateEnum
CREATE TYPE "colonia"."EditionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "colonia"."Role" AS ENUM ('COORDINATION', 'REGISTRATION', 'RECREATION', 'KITCHEN', 'PURCHASING', 'FINANCE');

-- CreateEnum
CREATE TYPE "colonia"."EnrollmentStatus" AS ENUM ('WAITLISTED', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "colonia"."AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');

-- CreateEnum
CREATE TYPE "colonia"."Severity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "colonia"."editions" (
    "id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "colonia"."EditionStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "editions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."volunteers" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,

    CONSTRAINT "volunteers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."users" (
    "id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."sessions" (
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "colonia"."teams" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."edition_assignments" (
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "role" "colonia"."Role" NOT NULL,
    "team_id" UUID,
    "classroom_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "edition_assignments_pkey" PRIMARY KEY ("edition_id","volunteer_id")
);

-- CreateTable
CREATE TABLE "colonia"."children" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "birth_date" DATE NOT NULL,

    CONSTRAINT "children_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."guardians" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."child_guardians" (
    "child_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "relationship" TEXT NOT NULL,

    CONSTRAINT "child_guardians_pkey" PRIMARY KEY ("child_id","guardian_id")
);

-- CreateTable
CREATE TABLE "colonia"."classrooms" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "age_group" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 20,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."enrollments" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "classroom_id" UUID,
    "status" "colonia"."EnrollmentStatus" NOT NULL DEFAULT 'WAITLISTED',
    "registered_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."attendance" (
    "enrollment_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "colonia"."AttendanceStatus" NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("enrollment_id","date")
);

-- CreateTable
CREATE TABLE "colonia"."occurrences" (
    "id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "colonia"."Severity" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMPTZ,

    CONSTRAINT "occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "edition_id" UUID,
    "action" TEXT NOT NULL,
    "target_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "editions_year_name_key" ON "colonia"."editions"("year", "name");

-- CreateIndex
CREATE UNIQUE INDEX "users_volunteer_id_key" ON "colonia"."users"("volunteer_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "colonia"."users"("username");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "colonia"."sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "colonia"."sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "teams_edition_id_id_key" ON "colonia"."teams"("edition_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_edition_id_name_key" ON "colonia"."teams"("edition_id", "name");

-- CreateIndex
CREATE INDEX "edition_assignments_volunteer_id_active_idx" ON "colonia"."edition_assignments"("volunteer_id", "active");

-- CreateIndex
CREATE INDEX "edition_assignments_edition_id_team_id_idx" ON "colonia"."edition_assignments"("edition_id", "team_id");

-- CreateIndex
CREATE INDEX "edition_assignments_edition_id_classroom_id_idx" ON "colonia"."edition_assignments"("edition_id", "classroom_id");

-- CreateIndex
CREATE INDEX "child_guardians_guardian_id_idx" ON "colonia"."child_guardians"("guardian_id");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_edition_id_id_key" ON "colonia"."classrooms"("edition_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_edition_id_name_key" ON "colonia"."classrooms"("edition_id", "name");

-- CreateIndex
CREATE INDEX "enrollments_child_id_idx" ON "colonia"."enrollments"("child_id");

-- CreateIndex
CREATE INDEX "enrollments_edition_id_classroom_id_status_idx" ON "colonia"."enrollments"("edition_id", "classroom_id", "status");

-- CreateIndex
CREATE INDEX "enrollments_edition_id_status_registered_at_id_idx" ON "colonia"."enrollments"("edition_id", "status", "registered_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_edition_id_child_id_key" ON "colonia"."enrollments"("edition_id", "child_id");

-- CreateIndex
CREATE INDEX "occurrences_enrollment_id_created_at_idx" ON "colonia"."occurrences"("enrollment_id", "created_at");

-- CreateIndex
CREATE INDEX "occurrences_created_by_idx" ON "colonia"."occurrences"("created_by");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "colonia"."audit_logs"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_edition_id_created_at_idx" ON "colonia"."audit_logs"("edition_id", "created_at");

-- AddForeignKey
ALTER TABLE "colonia"."users" ADD CONSTRAINT "users_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "colonia"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."teams" ADD CONSTRAINT "teams_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."edition_assignments" ADD CONSTRAINT "edition_assignments_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."edition_assignments" ADD CONSTRAINT "edition_assignments_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."edition_assignments" ADD CONSTRAINT "edition_assignments_edition_id_team_id_fkey" FOREIGN KEY ("edition_id", "team_id") REFERENCES "colonia"."teams"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."edition_assignments" ADD CONSTRAINT "edition_assignments_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."child_guardians" ADD CONSTRAINT "child_guardians_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "colonia"."children"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."child_guardians" ADD CONSTRAINT "child_guardians_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "colonia"."guardians"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."classrooms" ADD CONSTRAINT "classrooms_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."enrollments" ADD CONSTRAINT "enrollments_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."enrollments" ADD CONSTRAINT "enrollments_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "colonia"."children"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."enrollments" ADD CONSTRAINT "enrollments_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance" ADD CONSTRAINT "attendance_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "colonia"."enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."occurrences" ADD CONSTRAINT "occurrences_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "colonia"."enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."occurrences" ADD CONSTRAINT "occurrences_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."audit_logs" ADD CONSTRAINT "audit_logs_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE colonia.editions ADD CONSTRAINT edition_dates_valid CHECK (end_date >= start_date);
ALTER TABLE colonia.classrooms ADD CONSTRAINT classroom_capacity_valid CHECK (capacity BETWEEN 1 AND 20);
ALTER TABLE colonia.enrollments ADD CONSTRAINT confirmed_classroom_required
  CHECK (status <> 'CONFIRMED' OR classroom_id IS NOT NULL);

-- This schema is private to Fastify and must remain outside Supabase Data API exposure.
REVOKE ALL ON SCHEMA colonia FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA colonia FROM PUBLIC;
DO $$
DECLARE
  role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA colonia FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA colonia FROM %I', role_name);
    END IF;
  END LOOP;
END $$;

COMMIT;
