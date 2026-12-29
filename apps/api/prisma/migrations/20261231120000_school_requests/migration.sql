CREATE TYPE "SchoolRequestStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED');
CREATE TABLE "SchoolRequest" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "title" VARCHAR(240) NOT NULL,
  "description" VARCHAR(2000),
  "status" "SchoolRequestStatus" NOT NULL DEFAULT 'OPEN',
  "createdBy" UUID NOT NULL,
  "updatedBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SchoolRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SchoolRequest_tenantId_id_key" ON "SchoolRequest"("tenantId", "id");
CREATE INDEX "SchoolRequest_tenantId_status_createdAt_idx" ON "SchoolRequest"("tenantId", "status", "createdAt");
ALTER TABLE "SchoolRequest" ADD CONSTRAINT "SchoolRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SchoolRequest" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "SchoolRequest" USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
