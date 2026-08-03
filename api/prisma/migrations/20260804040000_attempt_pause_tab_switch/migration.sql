-- AlterTable
ALTER TABLE "subject_attempts" ADD COLUMN "paused_at" TIMESTAMP(3),
ADD COLUMN "remaining_ms" INTEGER,
ADD COLUMN "tab_switch_count" INTEGER NOT NULL DEFAULT 0;
