CREATE TYPE "CouncilDecisionAction" AS ENUM ('PROMOTE', 'REPEAT', 'TRANSFER', 'GRADUATE');

CREATE TABLE "ClassCouncilSession" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "sourceClassId" UUID NOT NULL,
    "sourceAcademicYearId" UUID NOT NULL,
    "destinationAcademicYearId" UUID NOT NULL,
    "resultRunId" UUID NOT NULL,
    "sourceSnapshotVersion" INTEGER NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClassCouncilSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClassCouncilDecision" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "sourceEnrollmentId" UUID NOT NULL,
    "action" "CouncilDecisionAction" NOT NULL,
    "targetSectionId" UUID,
    "targetClassId" UUID,
    "targetAcademicYearId" UUID,
    "note" VARCHAR(500) NOT NULL,
    "decidedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClassCouncilDecision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClassCouncilSession_tenantId_id_key" ON "ClassCouncilSession"("tenantId", "id");
CREATE INDEX "ClassCouncilSession_tenantId_sectionId_sourceAcademicYearId_sourceClassId_createdAt_idx" ON "ClassCouncilSession"("tenantId", "sectionId", "sourceAcademicYearId", "sourceClassId", "createdAt");
CREATE UNIQUE INDEX "ClassCouncilDecision_tenantId_sessionId_studentId_key" ON "ClassCouncilDecision"("tenantId", "sessionId", "studentId");
CREATE INDEX "ClassCouncilDecision_tenantId_sectionId_studentId_createdAt_idx" ON "ClassCouncilDecision"("tenantId", "sectionId", "studentId", "createdAt");

ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_sectionId_sourceClassId_fkey" FOREIGN KEY ("tenantId", "sectionId", "sourceClassId") REFERENCES "SchoolClass"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_sectionId_sourceAcademicYearId_fkey" FOREIGN KEY ("tenantId", "sectionId", "sourceAcademicYearId") REFERENCES "AcademicYear"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_sectionId_destinationAcademicYearId_fkey" FOREIGN KEY ("tenantId", "sectionId", "destinationAcademicYearId") REFERENCES "AcademicYear"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_sectionId_resultRunId_fkey" FOREIGN KEY ("tenantId", "sectionId", "resultRunId") REFERENCES "ResultRun"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilSession" ADD CONSTRAINT "ClassCouncilSession_tenantId_createdBy_fkey" FOREIGN KEY ("tenantId", "createdBy") REFERENCES "TenantMember"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_sessionId_fkey" FOREIGN KEY ("tenantId", "sessionId") REFERENCES "ClassCouncilSession"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "Student"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_sectionId_sourceEnrollmentId_fkey" FOREIGN KEY ("tenantId", "sectionId", "sourceEnrollmentId") REFERENCES "Enrollment"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_targetSectionId_targetClassId_fkey" FOREIGN KEY ("tenantId", "targetSectionId", "targetClassId") REFERENCES "SchoolClass"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_targetSectionId_targetAcademicYearId_fkey" FOREIGN KEY ("tenantId", "targetSectionId", "targetAcademicYearId") REFERENCES "AcademicYear"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClassCouncilDecision" ADD CONSTRAINT "ClassCouncilDecision_tenantId_decidedBy_fkey" FOREIGN KEY ("tenantId", "decidedBy") REFERENCES "TenantMember"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;