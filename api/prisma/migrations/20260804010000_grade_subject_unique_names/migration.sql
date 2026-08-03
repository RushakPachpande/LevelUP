-- AlterTable
CREATE UNIQUE INDEX "grades_school_id_label_key" ON "grades"("school_id", "label");

-- AlterTable
CREATE UNIQUE INDEX "subjects_school_id_name_key" ON "subjects"("school_id", "name");
