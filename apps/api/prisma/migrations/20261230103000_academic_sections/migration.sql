CREATE TYPE "AcademicEducationLevel" AS ENUM ('PRIMARY', 'SECONDARY');
CREATE TYPE "CurriculumSubsystem" AS ENUM ('ANGLOPHONE', 'FRANCOPHONE');
CREATE TYPE "AcademicSectionState" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE "AcademicSectionReviewState" AS ENUM ('PENDING', 'RESOLVED');

ALTER TABLE "Tenant" ADD COLUMN "academicSetupReviewRequired" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "AcademicSection" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "educationLevel" "AcademicEducationLevel" NOT NULL,
  "subsystem" "CurriculumSubsystem" NOT NULL,
  "state" "AcademicSectionState" NOT NULL DEFAULT 'ACTIVE',
  "defaultDocumentLanguage" VARCHAR(2) NOT NULL DEFAULT 'en',
  "configurationReviewed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcademicSection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcademicSection_tenantId_id_key" ON "AcademicSection"("tenantId", "id");
CREATE UNIQUE INDEX "AcademicSection_tenantId_name_key" ON "AcademicSection"("tenantId", "name");
CREATE INDEX "AcademicSection_tenantId_state_educationLevel_idx" ON "AcademicSection"("tenantId", "state", "educationLevel");
ALTER TABLE "AcademicSection" ADD CONSTRAINT "AcademicSection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "AcademicSectionBackfillReview" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "targetType" VARCHAR(40) NOT NULL,
  "targetId" UUID NOT NULL,
  "state" "AcademicSectionReviewState" NOT NULL DEFAULT 'PENDING',
  "resolvedBy" UUID,
  "resolvedAt" TIMESTAMP(3),
  "note" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AcademicSectionBackfillReview_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcademicSectionBackfillReview_tenantId_targetType_targetId_key" ON "AcademicSectionBackfillReview"("tenantId", "targetType", "targetId");
CREATE INDEX "AcademicSectionBackfillReview_tenantId_state_targetType_idx" ON "AcademicSectionBackfillReview"("tenantId", "state", "targetType");
ALTER TABLE "AcademicSectionBackfillReview" ADD CONSTRAINT "AcademicSectionBackfillReview_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicSection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AcademicSectionBackfillReview" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "AcademicSection"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY tenant_isolation ON "AcademicSectionBackfillReview"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "AcademicYear" ADD COLUMN "sectionId" UUID;
ALTER TABLE "SchoolClass" ADD COLUMN "sectionId" UUID;
ALTER TABLE "Enrollment" ADD COLUMN "sectionId" UUID;
ALTER TABLE "Subject" ADD COLUMN "sectionId" UUID;
ALTER TABLE "SubjectOffering" ADD COLUMN "sectionId" UUID;
ALTER TABLE "AcademicPeriod" ADD COLUMN "sectionId" UUID;
ALTER TABLE "Assessment" ADD COLUMN "sectionId" UUID;
ALTER TABLE "ResultRun" ADD COLUMN "sectionId" UUID;
ALTER TABLE "ResultSnapshot" ADD COLUMN "sectionId" UUID;
ALTER TABLE "Mark" ADD COLUMN "sectionId" UUID;

DROP INDEX "AcademicYear_tenantId_name_key";
DROP INDEX "SchoolClass_tenantId_name_key";
DROP INDEX "Enrollment_tenantId_studentId_academicYearId_key";
DROP INDEX "Subject_tenantId_code_key";
CREATE UNIQUE INDEX "AcademicYear_tenantId_sectionId_name_key" ON "AcademicYear"("tenantId", "sectionId", "name");
CREATE UNIQUE INDEX "SchoolClass_tenantId_sectionId_name_key" ON "SchoolClass"("tenantId", "sectionId", "name");
CREATE UNIQUE INDEX "Enrollment_tenantId_studentId_academicYearId_sectionId_key" ON "Enrollment"("tenantId", "studentId", "academicYearId", "sectionId");
CREATE UNIQUE INDEX "Subject_tenantId_sectionId_code_key" ON "Subject"("tenantId", "sectionId", "code");
CREATE UNIQUE INDEX "AcademicYear_tenantId_sectionId_id_key" ON "AcademicYear"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "SchoolClass_tenantId_sectionId_id_key" ON "SchoolClass"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "Enrollment_tenantId_sectionId_id_key" ON "Enrollment"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "SubjectOffering_tenantId_sectionId_id_key" ON "SubjectOffering"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "AcademicPeriod_tenantId_sectionId_id_key" ON "AcademicPeriod"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "Assessment_tenantId_sectionId_id_key" ON "Assessment"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "ResultRun_tenantId_sectionId_id_key" ON "ResultRun"("tenantId", "sectionId", "id");
CREATE UNIQUE INDEX "AcademicYear_legacy_tenantId_name_key" ON "AcademicYear"("tenantId", "name") WHERE "sectionId" IS NULL;
CREATE UNIQUE INDEX "SchoolClass_legacy_tenantId_name_key" ON "SchoolClass"("tenantId", "name") WHERE "sectionId" IS NULL;
CREATE UNIQUE INDEX "Enrollment_legacy_tenantId_studentId_academicYearId_key" ON "Enrollment"("tenantId", "studentId", "academicYearId") WHERE "sectionId" IS NULL;
CREATE UNIQUE INDEX "Subject_legacy_tenantId_code_key" ON "Subject"("tenantId", "code") WHERE "sectionId" IS NULL;

ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SchoolClass" ADD CONSTRAINT "SchoolClass_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SubjectOffering" ADD CONSTRAINT "SubjectOffering_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicPeriod" ADD CONSTRAINT "AcademicPeriod_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResultRun" ADD CONSTRAINT "ResultRun_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResultSnapshot" ADD CONSTRAINT "ResultSnapshot_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Mark" ADD CONSTRAINT "Mark_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "AcademicSectionBackfillReview" ("id", "tenantId", "targetType", "targetId")
SELECT gen_random_uuid(), "tenantId", 'AcademicYear', "id" FROM "AcademicYear"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'SchoolClass', "id" FROM "SchoolClass"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'Enrollment', "id" FROM "Enrollment"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'Subject', "id" FROM "Subject"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'SubjectOffering', "id" FROM "SubjectOffering"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'AcademicPeriod', "id" FROM "AcademicPeriod"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'Assessment', "id" FROM "Assessment"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'ResultRun', "id" FROM "ResultRun"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'ResultSnapshot', "id" FROM "ResultSnapshot"
UNION ALL SELECT gen_random_uuid(), "tenantId", 'Mark', "id" FROM "Mark";
