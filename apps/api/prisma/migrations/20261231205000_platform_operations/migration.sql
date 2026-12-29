ALTER TYPE "WebsiteContentType" ADD VALUE 'METRIC';

CREATE TYPE "PlatformAgreementDocumentStatus" AS ENUM ('DRAFT', 'ISSUED', 'ACCEPTED', 'REJECTED', 'SUPERSEDED');
CREATE TYPE "PlatformMigrationStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED');
CREATE TYPE "PlatformTrainingStatus" AS ENUM ('NOT_SCHEDULED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED');
CREATE TYPE "PlatformCustomServiceStatus" AS ENUM ('REQUESTED', 'SCOPED', 'PROPOSED', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED', 'CANCELLED');

CREATE TABLE "PlatformAgreementDocument" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "terms" JSONB NOT NULL,
    "status" "PlatformAgreementDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "createdById" UUID NOT NULL,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformAgreementDocument_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlatformAgreementDocument_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PlatformAgreementDocument_asset_tenant_fkey" FOREIGN KEY ("tenantId", "assetId") REFERENCES "MediaAsset"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PlatformAgreementDocument_dates_check" CHECK ("validUntil" > "validFrom")
);
CREATE UNIQUE INDEX "PlatformAgreementDocument_tenantId_id_key" ON "PlatformAgreementDocument"("tenantId", "id");
CREATE UNIQUE INDEX "PlatformAgreementDocument_tenantId_version_key" ON "PlatformAgreementDocument"("tenantId", "version");
CREATE INDEX "PlatformAgreementDocument_tenantId_status_createdAt_idx" ON "PlatformAgreementDocument"("tenantId", "status", "createdAt");

CREATE TABLE "PlatformOnboardingTrack" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "migrationStatus" "PlatformMigrationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "migrationTargetAt" TIMESTAMP(3),
    "migrationCompletedAt" TIMESTAMP(3),
    "trainingStatus" "PlatformTrainingStatus" NOT NULL DEFAULT 'NOT_SCHEDULED',
    "trainingTargetAt" TIMESTAMP(3),
    "trainingCompletedAt" TIMESTAMP(3),
    "notes" VARCHAR(2000),
    "updatedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformOnboardingTrack_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlatformOnboardingTrack_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlatformOnboardingTrack_tenantId_key" ON "PlatformOnboardingTrack"("tenantId");
CREATE INDEX "PlatformOnboardingTrack_migrationStatus_migrationTargetAt_idx" ON "PlatformOnboardingTrack"("migrationStatus", "migrationTargetAt");
CREATE INDEX "PlatformOnboardingTrack_trainingStatus_trainingTargetAt_idx" ON "PlatformOnboardingTrack"("trainingStatus", "trainingTargetAt");

CREATE TABLE "PlatformCustomService" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "scope" VARCHAR(3000) NOT NULL,
    "status" "PlatformCustomServiceStatus" NOT NULL DEFAULT 'REQUESTED',
    "amount" DECIMAL(12,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'XAF',
    "targetAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "notes" VARCHAR(2000),
    "createdById" UUID NOT NULL,
    "updatedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformCustomService_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlatformCustomService_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PlatformCustomService_tenantId_status_updatedAt_idx" ON "PlatformCustomService"("tenantId", "status", "updatedAt");

-- Existing active institutions receive one 30-day migration grace window when this feature is enabled.
INSERT INTO "PlatformSubscription" ("id", "tenantId", "planName", "amount", "currency", "startsAt", "endsAt", "status", "version", "createdById", "createdAt", "updatedAt")
SELECT gen_random_uuid(), t."id", 'Migration grace trial', 0, 'XAF', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '30 days', 'TRIAL', 1, gen_random_uuid(), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Tenant" t
WHERE t."status" = 'ACTIVE'
  AND NOT EXISTS (SELECT 1 FROM "PlatformSubscription" s WHERE s."tenantId" = t."id");
