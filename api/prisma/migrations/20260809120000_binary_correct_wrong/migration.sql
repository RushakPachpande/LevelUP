-- Binary grading only: drop fractional scores; store correct-count integers on attempts.

-- Recompute finalized attempt totals from is_correct (ignore legacy fractional scores).
UPDATE "subject_attempts" AS sa
SET
  "score" = (
    SELECT COUNT(*)::double precision
    FROM "attempt_responses" AS ar
    WHERE ar."attempt_id" = sa."id"
      AND ar."is_correct" = true
  ),
  "maxScore" = COALESCE(cardinality(sa."question_order"), 0)::double precision
WHERE sa."status" IN ('submitted', 'auto_submitted');

ALTER TABLE "attempt_responses" DROP COLUMN IF EXISTS "ai_score";
ALTER TABLE "attempt_responses" DROP COLUMN IF EXISTS "manual_score";

ALTER TABLE "subject_attempts"
  ALTER COLUMN "score" TYPE INTEGER USING (
    CASE WHEN "score" IS NULL THEN NULL ELSE ROUND("score")::integer END
  ),
  ALTER COLUMN "maxScore" TYPE INTEGER USING (
    CASE WHEN "maxScore" IS NULL THEN NULL ELSE ROUND("maxScore")::integer END
  );
