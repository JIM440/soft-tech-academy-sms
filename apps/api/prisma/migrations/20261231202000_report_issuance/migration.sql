CREATE TABLE "ReportTemplate" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "language" VARCHAR(2) NOT NULL,
    "config" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReportTemplate_tenantId_id_key" ON "ReportTemplate"("tenantId", "id");
CREATE INDEX "ReportTemplate_tenantId_sectionId_active_kind_idx" ON "ReportTemplate"("tenantId", "sectionId", "active", "kind");
ALTER TABLE "ReportTemplate" ADD CONSTRAINT "ReportTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportTemplate" ADD CONSTRAINT "ReportTemplate_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ReportIssuance" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "resultRunId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "snapshotVersion" INTEGER NOT NULL,
    "language" VARCHAR(2) NOT NULL,
    "format" VARCHAR(8) NOT NULL,
    "assetId" UUID NOT NULL,
    "learnerCount" INTEGER NOT NULL,
    "issuedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportIssuance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReportIssuance_tenantId_id_key" ON "ReportIssuance"("tenantId", "id");
CREATE INDEX "ReportIssuance_tenantId_sectionId_resultRunId_createdAt_idx" ON "ReportIssuance"("tenantId", "sectionId", "resultRunId", "createdAt");
ALTER TABLE "ReportIssuance" ADD CONSTRAINT "ReportIssuance_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportIssuance" ADD CONSTRAINT "ReportIssuance_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportIssuance" ADD CONSTRAINT "ReportIssuance_tenantId_sectionId_resultRunId_fkey" FOREIGN KEY ("tenantId", "sectionId", "resultRunId") REFERENCES "ResultRun"("tenantId", "sectionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportIssuance" ADD CONSTRAINT "ReportIssuance_tenantId_templateId_fkey" FOREIGN KEY ("tenantId", "templateId") REFERENCES "ReportTemplate"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
