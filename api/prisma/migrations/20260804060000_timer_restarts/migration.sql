-- AlterTable
ALTER TABLE "assessments" ADD COLUMN "max_restarts" INTEGER;

-- CreateTable
CREATE TABLE "subject_attempt_restarts" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "restart_count" INTEGER NOT NULL DEFAULT 0,
    "exhausted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subject_attempt_restarts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "subject_attempt_restarts_school_id_assessment_id_idx" ON "subject_attempt_restarts"("school_id", "assessment_id");

-- CreateIndex
CREATE UNIQUE INDEX "subject_attempt_restarts_student_id_assessment_id_subject_id_key" ON "subject_attempt_restarts"("student_id", "assessment_id", "subject_id");

-- AddForeignKey
ALTER TABLE "subject_attempt_restarts" ADD CONSTRAINT "subject_attempt_restarts_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_attempt_restarts" ADD CONSTRAINT "subject_attempt_restarts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_attempt_restarts" ADD CONSTRAINT "subject_attempt_restarts_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
