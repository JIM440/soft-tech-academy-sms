CREATE TYPE "PlatformAgreementStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED');
CREATE TYPE "PlatformExpenseStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "PlatformFinanceSnapshotStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "PlatformDistributionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "PlatformPartnershipAgreement" (
  "id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "partnerOneName" VARCHAR(160) NOT NULL,
  "partnerOneShareBps" INTEGER NOT NULL,
  "partnerTwoName" VARCHAR(160) NOT NULL,
  "partnerTwoShareBps" INTEGER NOT NULL,
  "termsSummary" VARCHAR(3000) NOT NULL,
  "signedCopyReference" VARCHAR(500),
  "effectiveAt" TIMESTAMP(3) NOT NULL,
  "status" "PlatformAgreementStatus" NOT NULL DEFAULT 'DRAFT',
  "createdById" UUID NOT NULL,
  "reviewedById" UUID,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformPartnershipAgreement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformPartnershipAgreement_shares_check" CHECK ("partnerOneShareBps" >= 0 AND "partnerTwoShareBps" >= 0 AND "partnerOneShareBps" + "partnerTwoShareBps" = 10000)
);
CREATE UNIQUE INDEX "PlatformPartnershipAgreement_version_key" ON "PlatformPartnershipAgreement"("version");
CREATE INDEX "PlatformPartnershipAgreement_status_effectiveAt_idx" ON "PlatformPartnershipAgreement"("status", "effectiveAt");

CREATE TABLE "PlatformExpense" (
  "id" UUID NOT NULL,
  "category" VARCHAR(100) NOT NULL,
  "description" VARCHAR(1000) NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF',
  "spentAt" TIMESTAMP(3) NOT NULL,
  "evidenceRef" VARCHAR(500),
  "status" "PlatformExpenseStatus" NOT NULL DEFAULT 'PENDING',
  "createdById" UUID NOT NULL,
  "reviewedById" UUID,
  "reviewNote" VARCHAR(500),
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformExpense_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformExpense_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "PlatformExpense_status_spentAt_idx" ON "PlatformExpense"("status", "spentAt");

CREATE TABLE "PlatformFinanceSnapshot" (
  "id" UUID NOT NULL,
  "agreementId" UUID NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "collectedAmount" DECIMAL(14,2) NOT NULL,
  "refundAmount" DECIMAL(14,2) NOT NULL,
  "expenseAmount" DECIMAL(14,2) NOT NULL,
  "distributableAmount" DECIMAL(14,2) NOT NULL,
  "partnerOneAmount" DECIMAL(14,2) NOT NULL,
  "partnerTwoAmount" DECIMAL(14,2) NOT NULL,
  "status" "PlatformFinanceSnapshotStatus" NOT NULL DEFAULT 'PENDING',
  "createdById" UUID NOT NULL,
  "reviewedById" UUID,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformFinanceSnapshot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformFinanceSnapshot_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "PlatformPartnershipAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PlatformFinanceSnapshot_period_check" CHECK ("periodEnd" > "periodStart")
);
CREATE UNIQUE INDEX "PlatformFinanceSnapshot_periodStart_periodEnd_agreementId_key" ON "PlatformFinanceSnapshot"("periodStart", "periodEnd", "agreementId");
CREATE INDEX "PlatformFinanceSnapshot_status_periodEnd_idx" ON "PlatformFinanceSnapshot"("status", "periodEnd");

CREATE TABLE "PlatformDistribution" (
  "id" UUID NOT NULL,
  "snapshotId" UUID NOT NULL,
  "partnerName" VARCHAR(160) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF',
  "reference" VARCHAR(120) NOT NULL,
  "distributedAt" TIMESTAMP(3) NOT NULL,
  "status" "PlatformDistributionStatus" NOT NULL DEFAULT 'PENDING',
  "createdById" UUID NOT NULL,
  "reviewedById" UUID,
  "reviewNote" VARCHAR(500),
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformDistribution_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlatformDistribution_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "PlatformFinanceSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PlatformDistribution_amount_check" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "PlatformDistribution_reference_key" ON "PlatformDistribution"("reference");
CREATE INDEX "PlatformDistribution_snapshotId_status_idx" ON "PlatformDistribution"("snapshotId", "status");
