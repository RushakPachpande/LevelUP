-- Simplify assessment session: remove heartbeat/pause/tab-switch/restart tracking.
-- Incomplete paused attempts are deleted so no stuck pause state remains.

-- Delete incomplete paused attempts (and cascaded responses via FK)
DELETE FROM "attempt_responses"
WHERE "attempt_id" IN (
  SELECT "id" FROM "subject_attempts" WHERE "status" = 'paused'
);

DELETE FROM "subject_attempts" WHERE "status" = 'paused';

DROP TABLE IF EXISTS "subject_attempt_restarts";

ALTER TABLE "assessments" DROP COLUMN IF EXISTS "max_restarts";

ALTER TABLE "subject_attempts" DROP COLUMN IF EXISTS "paused_at";
ALTER TABLE "subject_attempts" DROP COLUMN IF EXISTS "remaining_ms";
ALTER TABLE "subject_attempts" DROP COLUMN IF EXISTS "last_heartbeat";
ALTER TABLE "subject_attempts" DROP COLUMN IF EXISTS "tab_switch_count";
