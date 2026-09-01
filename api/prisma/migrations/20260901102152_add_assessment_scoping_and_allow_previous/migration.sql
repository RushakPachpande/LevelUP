-- DropForeignKey
ALTER TABLE "questions" DROP CONSTRAINT "questions_passage_id_fkey";

-- AlterTable
ALTER TABLE "assessments" ADD COLUMN     "allow_previous" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "passages" ADD COLUMN     "assessment_id" TEXT;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "assessment_id" TEXT;

-- CreateIndex
CREATE INDEX "passages_school_id_assessment_id_grade_id_subject_id_idx" ON "passages"("school_id", "assessment_id", "grade_id", "subject_id");

-- CreateIndex
CREATE INDEX "questions_school_id_assessment_id_grade_id_subject_id_statu_idx" ON "questions"("school_id", "assessment_id", "grade_id", "subject_id", "status");

-- AddForeignKey
ALTER TABLE "passages" ADD CONSTRAINT "passages_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_passage_id_fkey" FOREIGN KEY ("passage_id") REFERENCES "passages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
