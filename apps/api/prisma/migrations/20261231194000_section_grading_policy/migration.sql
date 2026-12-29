CREATE TYPE "AssessmentMode" AS ENUM ('NUMERIC', 'COMPETENCY', 'MIXED');

CREATE TABLE "GradingPolicy" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "assessmentMode" "AssessmentMode" NOT NULL,
    "config" JSONB NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GradingPolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GradingPolicy_tenantId_sectionId_version_key" ON "GradingPolicy"("tenantId", "sectionId", "version");
CREATE INDEX "GradingPolicy_tenantId_sectionId_createdAt_idx" ON "GradingPolicy"("tenantId", "sectionId", "createdAt");
ALTER TABLE "GradingPolicy" ADD CONSTRAINT "GradingPolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GradingPolicy" ADD CONSTRAINT "GradingPolicy_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;