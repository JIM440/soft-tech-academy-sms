-- CreateEnum
CREATE TYPE "student_lifecycle_status" AS ENUM ('ACTIVE', 'ARCHIVED', 'GRADUATED');

-- CreateEnum
CREATE TYPE "enrollment_status" AS ENUM ('ACTIVE', 'COMPLETED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "matricule" VARCHAR(50) NOT NULL,
    "given_name" VARCHAR(100) NOT NULL,
    "family_name" VARCHAR(100) NOT NULL,
    "lifecycle_status" "student_lifecycle_status" NOT NULL DEFAULT 'ACTIVE',
    "gender" VARCHAR(20),
    "custom_fields" JSONB,
    "portrait_asset_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classrooms" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "level" VARCHAR(32) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "class_teacher_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_subjects" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_id" UUID,
    "coefficient" DECIMAL(6,2) NOT NULL,
    "max_mark" DECIMAL(7,2) NOT NULL DEFAULT 20,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "class_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "status" "enrollment_status" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_placements" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "classroom_id" UUID NOT NULL,
    "placed_by_id" UUID,
    "effective_from" TIMESTAMPTZ(3) NOT NULL,
    "effective_to" TIMESTAMPTZ(3),
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_placements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "students_school_id_family_name_given_name_idx" ON "students"("school_id", "family_name", "given_name");

-- CreateIndex
CREATE UNIQUE INDEX "students_school_id_matricule_key" ON "students"("school_id", "matricule");

-- CreateIndex
CREATE UNIQUE INDEX "students_school_id_id_key" ON "students"("school_id", "id");

-- CreateIndex
CREATE INDEX "subjects_school_id_active_name_idx" ON "subjects"("school_id", "active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_school_id_code_key" ON "subjects"("school_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_school_id_id_key" ON "subjects"("school_id", "id");

-- CreateIndex
CREATE INDEX "classrooms_school_id_academic_year_id_section_id_active_pos_idx" ON "classrooms"("school_id", "academic_year_id", "section_id", "active", "position");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_school_id_academic_year_id_section_id_name_key" ON "classrooms"("school_id", "academic_year_id", "section_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_school_id_academic_year_id_id_key" ON "classrooms"("school_id", "academic_year_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_school_id_academic_year_id_section_id_id_key" ON "classrooms"("school_id", "academic_year_id", "section_id", "id");

-- CreateIndex
CREATE INDEX "class_subjects_school_id_academic_year_id_teacher_id_active_idx" ON "class_subjects"("school_id", "academic_year_id", "teacher_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "class_subjects_school_id_academic_year_id_classroom_id_subj_key" ON "class_subjects"("school_id", "academic_year_id", "classroom_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_subjects_school_id_academic_year_id_classroom_id_id_key" ON "class_subjects"("school_id", "academic_year_id", "classroom_id", "id");

-- CreateIndex
CREATE INDEX "enrollments_school_id_academic_year_id_classroom_id_status_idx" ON "enrollments"("school_id", "academic_year_id", "classroom_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_school_id_student_id_academic_year_id_key" ON "enrollments"("school_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_school_id_academic_year_id_id_key" ON "enrollments"("school_id", "academic_year_id", "id");

-- CreateIndex
CREATE INDEX "enrollment_placements_school_id_academic_year_id_enrollment_idx" ON "enrollment_placements"("school_id", "academic_year_id", "enrollment_id", "effective_from");

-- CreateIndex
CREATE INDEX "enrollment_placements_school_id_academic_year_id_classroom__idx" ON "enrollment_placements"("school_id", "academic_year_id", "classroom_id", "effective_from");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_school_id_section_id_fkey" FOREIGN KEY ("school_id", "section_id") REFERENCES "sections"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_school_id_class_teacher_id_fkey" FOREIGN KEY ("school_id", "class_teacher_id") REFERENCES "school_users"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_academic_year_id_classroom_id_fkey" FOREIGN KEY ("school_id", "academic_year_id", "classroom_id") REFERENCES "classrooms"("school_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_subject_id_fkey" FOREIGN KEY ("school_id", "subject_id") REFERENCES "subjects"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_school_id_teacher_id_fkey" FOREIGN KEY ("school_id", "teacher_id") REFERENCES "school_users"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_school_id_academic_year_id_classroom_id_fkey" FOREIGN KEY ("school_id", "academic_year_id", "classroom_id") REFERENCES "classrooms"("school_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_placements" ADD CONSTRAINT "enrollment_placements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_placements" ADD CONSTRAINT "enrollment_placements_school_id_academic_year_id_enrollmen_fkey" FOREIGN KEY ("school_id", "academic_year_id", "enrollment_id") REFERENCES "enrollments"("school_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_placements" ADD CONSTRAINT "enrollment_placements_school_id_academic_year_id_classroom_fkey" FOREIGN KEY ("school_id", "academic_year_id", "classroom_id") REFERENCES "classrooms"("school_id", "academic_year_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_placements" ADD CONSTRAINT "enrollment_placements_school_id_placed_by_id_fkey" FOREIGN KEY ("school_id", "placed_by_id") REFERENCES "school_users"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraints not represented by Prisma.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "class_subjects"
  ADD CONSTRAINT "class_subjects_coefficient_positive" CHECK ("coefficient" > 0),
  ADD CONSTRAINT "class_subjects_max_mark_positive" CHECK ("max_mark" > 0);
ALTER TABLE "enrollment_placements"
  ADD CONSTRAINT "enrollment_placements_valid_interval" CHECK ("effective_to" IS NULL OR "effective_from" < "effective_to");
ALTER TABLE "academic_years"
  ADD CONSTRAINT "academic_years_non_overlapping" EXCLUDE USING gist
    ("school_id" WITH =, daterange("starts_on", "ends_on", '[)') WITH &&);
ALTER TABLE "enrollment_placements"
  ADD CONSTRAINT "enrollment_placements_non_overlapping" EXCLUDE USING gist
    ("school_id" WITH =, "enrollment_id" WITH =,
     tstzrange("effective_from", COALESCE("effective_to", 'infinity'::timestamptz), '[)') WITH &&);

-- Every new academic table has the same forced tenant RLS boundary as foundation data.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'students', 'subjects', 'classrooms', 'class_subjects', 'enrollments', 'enrollment_placements'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (school_id::text = current_setting(''app.tenant_id'', true)) WITH CHECK (school_id::text = current_setting(''app.tenant_id'', true))',
      table_name || '_school_scope', table_name
    );
  END LOOP;
END $$;
