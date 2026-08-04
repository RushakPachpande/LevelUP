-- AlterEnum (PostgreSQL)
ALTER TYPE "AttemptStatus" ADD VALUE IF NOT EXISTS 'paused';
ALTER TYPE "AttemptStatus" ADD VALUE IF NOT EXISTS 'voided';

-- AlterTable
ALTER TABLE "subject_attempts" ADD COLUMN IF NOT EXISTS "last_heartbeat" TIMESTAMP(3);
