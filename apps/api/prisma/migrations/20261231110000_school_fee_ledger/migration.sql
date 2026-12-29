CREATE TYPE "FeePaymentStatus" AS ENUM ('POSTED', 'REVERSED');
CREATE TYPE "FeePaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CHEQUE', 'OTHER');

CREATE TABLE "FeeAccount" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "studentId" UUID NOT NULL,
  "academicYearId" UUID NOT NULL,
  "amountDue" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FeeAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeeAccount_tenantId_studentId_academicYearId_key" ON "FeeAccount"("tenantId", "studentId", "academicYearId");
CREATE UNIQUE INDEX "FeeAccount_tenantId_id_key" ON "FeeAccount"("tenantId", "id");
CREATE INDEX "FeeAccount_tenantId_academicYearId_idx" ON "FeeAccount"("tenantId", "academicYearId");
ALTER TABLE "FeeAccount" ADD CONSTRAINT "FeeAccount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeeAccount" ADD CONSTRAINT "FeeAccount_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "Student"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeeAccount" ADD CONSTRAINT "FeeAccount_tenantId_academicYearId_fkey" FOREIGN KEY ("tenantId", "academicYearId") REFERENCES "AcademicYear"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "FeePayment" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "accountId" UUID NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "method" "FeePaymentMethod" NOT NULL,
  "reference" VARCHAR(100),
  "status" "FeePaymentStatus" NOT NULL DEFAULT 'POSTED',
  "recordedBy" UUID NOT NULL,
  "reversedBy" UUID,
  "reversalReason" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reversedAt" TIMESTAMP(3),
  CONSTRAINT "FeePayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeePayment_tenantId_id_key" ON "FeePayment"("tenantId", "id");
CREATE INDEX "FeePayment_tenantId_accountId_status_createdAt_idx" ON "FeePayment"("tenantId", "accountId", "status", "createdAt");
ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_tenantId_accountId_fkey" FOREIGN KEY ("tenantId", "accountId") REFERENCES "FeeAccount"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FeePayment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "FeeAccount" USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY tenant_isolation ON "FeePayment" USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
