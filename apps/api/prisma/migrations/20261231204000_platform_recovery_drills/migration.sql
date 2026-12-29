CREATE TYPE "PlatformRecoveryDrillStatus" AS ENUM ('PASSED', 'FAILED');

CREATE TABLE "PlatformRecoveryDrill" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "environment" VARCHAR(32) NOT NULL DEFAULT 'ISOLATED_STAGING',
    "backupReference" VARCHAR(180) NOT NULL,
    "backupCapturedAt" TIMESTAMP(3) NOT NULL,
    "restoreStartedAt" TIMESTAMP(3) NOT NULL,
    "restoreCompletedAt" TIMESTAMP(3) NOT NULL,
    "rpoMinutes" INTEGER NOT NULL,
    "rtoSeconds" INTEGER NOT NULL,
    "status" "PlatformRecoveryDrillStatus" NOT NULL,
    "checks" JSONB NOT NULL,
    "findings" VARCHAR(2000),
    "followUp" VARCHAR(2000),
    "recordedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformRecoveryDrill_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlatformRecoveryDrill_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "PlatformIdentity"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PlatformRecoveryDrill_rpoMinutes_check" CHECK ("rpoMinutes" >= 0),
    CONSTRAINT "PlatformRecoveryDrill_rtoSeconds_check" CHECK ("rtoSeconds" >= 0)
);

CREATE INDEX "PlatformRecoveryDrill_createdAt_idx" ON "PlatformRecoveryDrill"("createdAt");
CREATE INDEX "PlatformRecoveryDrill_status_createdAt_idx" ON "PlatformRecoveryDrill"("status", "createdAt");
