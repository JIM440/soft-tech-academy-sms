CREATE TABLE "AcademicComment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "language" VARCHAR(2) NOT NULL,
    "minimumPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maximumPercent" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "text" VARCHAR(1000) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcademicComment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcademicComment_tenantId_sectionId_code_language_key" ON "AcademicComment"("tenantId", "sectionId", "code", "language");
CREATE UNIQUE INDEX "AcademicComment_tenantId_id_key" ON "AcademicComment"("tenantId", "id");
CREATE INDEX "AcademicComment_tenantId_sectionId_language_active_idx" ON "AcademicComment"("tenantId", "sectionId", "language", "active");
ALTER TABLE "AcademicComment" ADD CONSTRAINT "AcademicComment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicComment" ADD CONSTRAINT "AcademicComment_tenantId_sectionId_fkey" FOREIGN KEY ("tenantId", "sectionId") REFERENCES "AcademicSection"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicComment" ADD CONSTRAINT "AcademicComment_tenantId_createdBy_fkey" FOREIGN KEY ("tenantId", "createdBy") REFERENCES "TenantMember"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
