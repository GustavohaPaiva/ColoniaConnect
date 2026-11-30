-- CreateEnum
CREATE TYPE "colonia"."RestrictionScope" AS ENUM ('DIETARY', 'FOOD_ALLERGY', 'OTHER_ALLERGY');

-- CreateEnum
CREATE TYPE "colonia"."OccurrenceType" AS ENUM ('BEHAVIOR', 'HEALTH', 'ACCIDENT', 'CONFLICT', 'LOST_ITEM', 'OTHER');

-- CreateEnum
CREATE TYPE "colonia"."OccurrenceLevel" AS ENUM ('GREEN', 'YELLOW', 'ORANGE', 'RED');

-- CreateEnum
CREATE TYPE "colonia"."OccurrenceStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "colonia"."ActivityOrigin" AS ENUM ('GENERAL', 'LOCAL');

-- CreateEnum
CREATE TYPE "colonia"."TaskStatus" AS ENUM ('PENDING_APPROVAL', 'READY', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "colonia"."MoneyDirection" AS ENUM ('IN', 'OUT');

-- AlterEnum
ALTER TYPE "colonia"."EnrollmentStatus" ADD VALUE 'RESERVED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "colonia"."Role" ADD VALUE 'CLASS_COORDINATOR';
ALTER TYPE "colonia"."Role" ADD VALUE 'MONITOR';

-- AlterTable
ALTER TABLE "colonia"."attendance" ADD COLUMN     "marked_at" TIMESTAMPTZ,
ADD COLUMN     "marked_by" UUID;

-- AlterTable
ALTER TABLE "colonia"."children" ADD COLUMN     "father_name" TEXT,
ADD COLUMN     "mother_name" TEXT;

-- AlterTable
ALTER TABLE "colonia"."classrooms" ADD COLUMN     "max_age" INTEGER,
ADD COLUMN     "min_age" INTEGER;

-- AlterTable
ALTER TABLE "colonia"."editions" ADD COLUMN     "age_reference_date" DATE,
ADD COLUMN     "close_justification" TEXT,
ADD COLUMN     "closed_at" TIMESTAMPTZ,
ADD COLUMN     "closed_by" UUID;

UPDATE "colonia"."editions" SET "age_reference_date" = "start_date" WHERE "age_reference_date" IS NULL;
ALTER TABLE "colonia"."editions" ALTER COLUMN "age_reference_date" SET NOT NULL;

-- AlterTable
ALTER TABLE "colonia"."enrollments" ADD COLUMN     "resolved_at" TIMESTAMPTZ,
ADD COLUMN     "resolved_by" UUID;

-- AlterTable
ALTER TABLE "colonia"."occurrences" ADD COLUMN     "alert_coordination" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "closed_at" TIMESTAMPTZ,
ADD COLUMN     "closed_by" UUID,
ADD COLUMN     "level" "colonia"."OccurrenceLevel" NOT NULL DEFAULT 'GREEN',
ADD COLUMN     "status" "colonia"."OccurrenceStatus" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "type" "colonia"."OccurrenceType" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "severity" SET DEFAULT 'LOW';

-- CreateTable
CREATE TABLE "colonia"."attendance_changes" (
    "id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "colonia"."AttendanceStatus" NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."attendance_calls" (
    "classroom_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "edition_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ,
    "closed_by" UUID,

    CONSTRAINT "attendance_calls_pkey" PRIMARY KEY ("classroom_id","date")
);

-- CreateTable
CREATE TABLE "colonia"."call_events" (
    "id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "action" TEXT NOT NULL,
    "justification" TEXT,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."staff_attendance" (
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "team_id" UUID,
    "classroom_id" UUID,
    "status" "colonia"."AttendanceStatus" NOT NULL,
    "marked_by" UUID NOT NULL,
    "marked_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "staff_attendance_pkey" PRIMARY KEY ("edition_id","volunteer_id","date")
);

-- CreateTable
CREATE TABLE "colonia"."staff_attendance_changes" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "volunteer_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "colonia"."AttendanceStatus" NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_attendance_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."visitor_days" (
    "edition_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "count" INTEGER NOT NULL,
    "recorded_by" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "visitor_days_pkey" PRIMARY KEY ("edition_id","date")
);

-- CreateTable
CREATE TABLE "colonia"."daily_menus" (
    "edition_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "breakfast" TEXT NOT NULL,
    "lunch" TEXT NOT NULL,
    "afternoon_snack" TEXT NOT NULL,
    "updated_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "daily_menus_pkey" PRIMARY KEY ("edition_id","date")
);

-- CreateTable
CREATE TABLE "colonia"."restriction_terms" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "scope" "colonia"."RestrictionScope" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restriction_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."child_restrictions" (
    "id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "term_id" UUID,
    "scope" "colonia"."RestrictionScope" NOT NULL,
    "original_text" TEXT,
    "corrected_text" TEXT,
    "notes" TEXT,
    "removed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_restrictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."medications" (
    "id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "schedule" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "removed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "medications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."occurrence_revisions" (
    "id" UUID NOT NULL,
    "occurrence_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "type" "colonia"."OccurrenceType" NOT NULL,
    "level" "colonia"."OccurrenceLevel" NOT NULL,
    "alert_coordination" BOOLEAN NOT NULL,
    "status" "colonia"."OccurrenceStatus" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occurrence_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."notifications" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."activities" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "origin" "colonia"."ActivityOrigin" NOT NULL,
    "team_id" UUID,
    "whole_edition" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."activity_classrooms" (
    "activity_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,

    CONSTRAINT "activity_classrooms_pkey" PRIMARY KEY ("activity_id","classroom_id")
);

-- CreateTable
CREATE TABLE "colonia"."schedule_conflicts" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "general_activity_id" UUID NOT NULL,
    "local_activity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_conflicts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."tasks" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "target_team_id" UUID,
    "target_classroom_id" UUID,
    "assignee_volunteer_id" UUID,
    "status" "colonia"."TaskStatus" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ,
    "completed_by" UUID,
    "completed_at" TIMESTAMPTZ,
    "cancelled_by" UUID,
    "cancelled_at" TIMESTAMPTZ,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."task_events" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."ledger_entries" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "direction" "colonia"."MoneyDirection" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT NOT NULL,
    "occurred_on" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "reverses_id" UUID,
    "purchase_id" UUID,
    "sponsor_id" UUID,
    "idempotency_key" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."purchases" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "occurred_on" DATE NOT NULL,
    "notes" TEXT,
    "receipt_name" TEXT,
    "receipt_data" BYTEA,
    "idempotency_key" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colonia"."sponsors" (
    "id" UUID NOT NULL,
    "edition_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT,
    "promised_support" TEXT NOT NULL,
    "delivery" TEXT,
    "counterpart" TEXT,
    "logo_name" TEXT,
    "logo_data" BYTEA,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_changes_enrollment_id_date_created_at_idx" ON "colonia"."attendance_changes"("enrollment_id", "date", "created_at");

-- CreateIndex
CREATE INDEX "attendance_calls_edition_id_date_idx" ON "colonia"."attendance_calls"("edition_id", "date");

-- CreateIndex
CREATE INDEX "call_events_classroom_id_date_created_at_idx" ON "colonia"."call_events"("classroom_id", "date", "created_at");

-- CreateIndex
CREATE INDEX "staff_attendance_edition_id_date_idx" ON "colonia"."staff_attendance"("edition_id", "date");

-- CreateIndex
CREATE INDEX "staff_attendance_changes_edition_id_volunteer_id_date_creat_idx" ON "colonia"."staff_attendance_changes"("edition_id", "volunteer_id", "date", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "restriction_terms_scope_label_key" ON "colonia"."restriction_terms"("scope", "label");

-- CreateIndex
CREATE INDEX "child_restrictions_child_id_idx" ON "colonia"."child_restrictions"("child_id");

-- CreateIndex
CREATE INDEX "medications_child_id_idx" ON "colonia"."medications"("child_id");

-- CreateIndex
CREATE INDEX "occurrence_revisions_occurrence_id_created_at_idx" ON "colonia"."occurrence_revisions"("occurrence_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "colonia"."notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "activities_edition_id_date_idx" ON "colonia"."activities"("edition_id", "date");

-- CreateIndex
CREATE INDEX "activity_classrooms_edition_id_classroom_id_idx" ON "colonia"."activity_classrooms"("edition_id", "classroom_id");

-- CreateIndex
CREATE INDEX "schedule_conflicts_edition_id_created_at_idx" ON "colonia"."schedule_conflicts"("edition_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_conflicts_general_activity_id_local_activity_id_key" ON "colonia"."schedule_conflicts"("general_activity_id", "local_activity_id");

-- CreateIndex
CREATE INDEX "tasks_edition_id_status_idx" ON "colonia"."tasks"("edition_id", "status");

-- CreateIndex
CREATE INDEX "task_events_task_id_created_at_idx" ON "colonia"."task_events"("task_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_reverses_id_key" ON "colonia"."ledger_entries"("reverses_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_purchase_id_key" ON "colonia"."ledger_entries"("purchase_id");

-- CreateIndex
CREATE INDEX "ledger_entries_edition_id_occurred_on_idx" ON "colonia"."ledger_entries"("edition_id", "occurred_on");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_edition_id_idempotency_key_key" ON "colonia"."ledger_entries"("edition_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "purchases_edition_id_occurred_on_idx" ON "colonia"."purchases"("edition_id", "occurred_on");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_edition_id_idempotency_key_key" ON "colonia"."purchases"("edition_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "sponsors_edition_id_name_idx" ON "colonia"."sponsors"("edition_id", "name");

-- CreateIndex
CREATE INDEX "children_birth_date_idx" ON "colonia"."children"("birth_date");

-- AddForeignKey
ALTER TABLE "colonia"."editions" ADD CONSTRAINT "editions_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."enrollments" ADD CONSTRAINT "enrollments_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance" ADD CONSTRAINT "attendance_marked_by_fkey" FOREIGN KEY ("marked_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance_changes" ADD CONSTRAINT "attendance_changes_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "colonia"."enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance_changes" ADD CONSTRAINT "attendance_changes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance_calls" ADD CONSTRAINT "attendance_calls_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance_calls" ADD CONSTRAINT "attendance_calls_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."attendance_calls" ADD CONSTRAINT "attendance_calls_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."call_events" ADD CONSTRAINT "call_events_classroom_id_date_fkey" FOREIGN KEY ("classroom_id", "date") REFERENCES "colonia"."attendance_calls"("classroom_id", "date") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."call_events" ADD CONSTRAINT "call_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance" ADD CONSTRAINT "staff_attendance_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance" ADD CONSTRAINT "staff_attendance_volunteer_id_fkey" FOREIGN KEY ("volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance" ADD CONSTRAINT "staff_attendance_edition_id_team_id_fkey" FOREIGN KEY ("edition_id", "team_id") REFERENCES "colonia"."teams"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance" ADD CONSTRAINT "staff_attendance_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance" ADD CONSTRAINT "staff_attendance_marked_by_fkey" FOREIGN KEY ("marked_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."staff_attendance_changes" ADD CONSTRAINT "staff_attendance_changes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."visitor_days" ADD CONSTRAINT "visitor_days_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."visitor_days" ADD CONSTRAINT "visitor_days_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."daily_menus" ADD CONSTRAINT "daily_menus_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."daily_menus" ADD CONSTRAINT "daily_menus_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."restriction_terms" ADD CONSTRAINT "restriction_terms_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."child_restrictions" ADD CONSTRAINT "child_restrictions_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "colonia"."children"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."child_restrictions" ADD CONSTRAINT "child_restrictions_term_id_fkey" FOREIGN KEY ("term_id") REFERENCES "colonia"."restriction_terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."medications" ADD CONSTRAINT "medications_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "colonia"."children"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."occurrences" ADD CONSTRAINT "occurrences_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."occurrence_revisions" ADD CONSTRAINT "occurrence_revisions_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "colonia"."occurrences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."occurrence_revisions" ADD CONSTRAINT "occurrence_revisions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."notifications" ADD CONSTRAINT "notifications_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."activities" ADD CONSTRAINT "activities_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."activities" ADD CONSTRAINT "activities_edition_id_team_id_fkey" FOREIGN KEY ("edition_id", "team_id") REFERENCES "colonia"."teams"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."activities" ADD CONSTRAINT "activities_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."activity_classrooms" ADD CONSTRAINT "activity_classrooms_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "colonia"."activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."activity_classrooms" ADD CONSTRAINT "activity_classrooms_edition_id_classroom_id_fkey" FOREIGN KEY ("edition_id", "classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."schedule_conflicts" ADD CONSTRAINT "schedule_conflicts_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."schedule_conflicts" ADD CONSTRAINT "schedule_conflicts_general_activity_id_fkey" FOREIGN KEY ("general_activity_id") REFERENCES "colonia"."activities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."schedule_conflicts" ADD CONSTRAINT "schedule_conflicts_local_activity_id_fkey" FOREIGN KEY ("local_activity_id") REFERENCES "colonia"."activities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_completed_by_fkey" FOREIGN KEY ("completed_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_cancelled_by_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_edition_id_target_team_id_fkey" FOREIGN KEY ("edition_id", "target_team_id") REFERENCES "colonia"."teams"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_edition_id_target_classroom_id_fkey" FOREIGN KEY ("edition_id", "target_classroom_id") REFERENCES "colonia"."classrooms"("edition_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."tasks" ADD CONSTRAINT "tasks_assignee_volunteer_id_fkey" FOREIGN KEY ("assignee_volunteer_id") REFERENCES "colonia"."volunteers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."task_events" ADD CONSTRAINT "task_events_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "colonia"."tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."task_events" ADD CONSTRAINT "task_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."ledger_entries" ADD CONSTRAINT "ledger_entries_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."ledger_entries" ADD CONSTRAINT "ledger_entries_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "colonia"."ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."ledger_entries" ADD CONSTRAINT "ledger_entries_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "colonia"."purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."ledger_entries" ADD CONSTRAINT "ledger_entries_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "colonia"."sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."purchases" ADD CONSTRAINT "purchases_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."purchases" ADD CONSTRAINT "purchases_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."sponsors" ADD CONSTRAINT "sponsors_edition_id_fkey" FOREIGN KEY ("edition_id") REFERENCES "colonia"."editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "colonia"."sponsors" ADD CONSTRAINT "sponsors_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "colonia"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
