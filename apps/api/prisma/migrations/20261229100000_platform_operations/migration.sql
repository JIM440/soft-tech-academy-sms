CREATE TYPE "PlatformQuoteStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED');
CREATE TYPE "PlatformSubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "PlatformPaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "PlatformSupportStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED', 'EXPIRED');

ALTER TABLE "Tenant" ADD COLUMN "verifiedAt" TIMESTAMP(3), ADD COLUMN "verifiedById" UUID, ADD COLUMN "verificationNote" VARCHAR(500);

CREATE TABLE "PlatformOperatorInvite" (
  "id" UUID NOT NULL, "email" VARCHAR(254) NOT NULL, "fullName" VARCHAR(160) NOT NULL,
  "role" "PlatformRole" NOT NULL, "tokenHash" VARCHAR(64) NOT NULL, "invitedById" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL, "acceptedAt" TIMESTAMP(3), "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PlatformOperatorInvite_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformQuote" (
  "id" UUID NOT NULL, "offerRequestId" UUID, "tenantId" UUID, "institutionName" VARCHAR(160) NOT NULL,
  "contactName" VARCHAR(120) NOT NULL, "email" VARCHAR(254) NOT NULL, "studentCountBand" VARCHAR(24) NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL, "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF', "validUntil" TIMESTAMP(3) NOT NULL,
  "status" "PlatformQuoteStatus" NOT NULL DEFAULT 'DRAFT', "notes" VARCHAR(1000), "createdById" UUID NOT NULL,
  "reviewedById" UUID, "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlatformQuote_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformSubscription" (
  "id" UUID NOT NULL, "tenantId" UUID NOT NULL, "planName" VARCHAR(100) NOT NULL, "amount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF', "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL,
  "status" "PlatformSubscriptionStatus" NOT NULL DEFAULT 'TRIAL', "version" INTEGER NOT NULL DEFAULT 1,
  "createdById" UUID NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlatformSubscription_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformPaymentApproval" (
  "id" UUID NOT NULL, "tenantId" UUID NOT NULL, "subscriptionId" UUID NOT NULL, "amount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF', "reference" VARCHAR(120) NOT NULL, "receivedAt" TIMESTAMP(3) NOT NULL,
  "evidenceNote" VARCHAR(1000), "status" "PlatformPaymentStatus" NOT NULL DEFAULT 'PENDING', "reviewedById" UUID,
  "reviewNote" VARCHAR(500), "reviewedAt" TIMESTAMP(3), "createdById" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PlatformPaymentApproval_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlatformSupportGrant" (
  "id" UUID NOT NULL, "tenantId" UUID NOT NULL, "reason" VARCHAR(500) NOT NULL,
  "status" "PlatformSupportStatus" NOT NULL DEFAULT 'PENDING', "requestedById" UUID NOT NULL,
  "approvedById" UUID, "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt" TIMESTAMP(3), "expiresAt" TIMESTAMP(3), "revokedAt" TIMESTAMP(3),
  CONSTRAINT "PlatformSupportGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformOperatorInvite_tokenHash_key" ON "PlatformOperatorInvite"("tokenHash");
CREATE INDEX "PlatformOperatorInvite_email_createdAt_idx" ON "PlatformOperatorInvite"("email", "createdAt");
CREATE INDEX "PlatformOperatorInvite_expiresAt_acceptedAt_revokedAt_idx" ON "PlatformOperatorInvite"("expiresAt", "acceptedAt", "revokedAt");
CREATE INDEX "PlatformQuote_status_createdAt_idx" ON "PlatformQuote"("status", "createdAt");
CREATE INDEX "PlatformQuote_tenantId_createdAt_idx" ON "PlatformQuote"("tenantId", "createdAt");
CREATE INDEX "PlatformSubscription_tenantId_status_endsAt_idx" ON "PlatformSubscription"("tenantId", "status", "endsAt");
CREATE INDEX "PlatformPaymentApproval_status_createdAt_idx" ON "PlatformPaymentApproval"("status", "createdAt");
CREATE INDEX "PlatformPaymentApproval_tenantId_subscriptionId_idx" ON "PlatformPaymentApproval"("tenantId", "subscriptionId");
CREATE INDEX "PlatformSupportGrant_tenantId_status_expiresAt_idx" ON "PlatformSupportGrant"("tenantId", "status", "expiresAt");
CREATE INDEX "PlatformSupportGrant_status_requestedAt_idx" ON "PlatformSupportGrant"("status", "requestedAt");
