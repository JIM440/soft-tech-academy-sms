CREATE TYPE "PlatformPriceStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED');
CREATE TYPE "PlatformRefundStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "PlatformPriceVersion" (
  "id" UUID NOT NULL, "planName" VARCHAR(100) NOT NULL, "version" INTEGER NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL, "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF',
  "effectiveAt" TIMESTAMP(3) NOT NULL, "status" "PlatformPriceStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" VARCHAR(1000), "createdById" UUID NOT NULL, "reviewedById" UUID, "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PlatformPriceVersion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformRefundApproval" (
  "id" UUID NOT NULL, "paymentId" UUID NOT NULL, "tenantId" UUID NOT NULL, "amount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF', "reason" VARCHAR(500) NOT NULL,
  "status" "PlatformRefundStatus" NOT NULL DEFAULT 'PENDING', "createdById" UUID NOT NULL,
  "reviewedById" UUID, "reviewedAt" TIMESTAMP(3), "reviewNote" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PlatformRefundApproval_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "PlatformSubscription" ADD COLUMN "priceVersionId" UUID;
CREATE UNIQUE INDEX "PlatformPriceVersion_planName_version_key" ON "PlatformPriceVersion"("planName", "version");
CREATE INDEX "PlatformPriceVersion_status_effectiveAt_idx" ON "PlatformPriceVersion"("status", "effectiveAt");
CREATE INDEX "PlatformRefundApproval_status_createdAt_idx" ON "PlatformRefundApproval"("status", "createdAt");
CREATE INDEX "PlatformRefundApproval_paymentId_idx" ON "PlatformRefundApproval"("paymentId");
