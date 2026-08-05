-- AlterTable
ALTER TABLE "students" ADD COLUMN "school_name" TEXT;

-- CreateIndex
CREATE INDEX "students_school_id_school_name_idx" ON "students"("school_id", "school_name");
