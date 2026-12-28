CREATE TYPE "PlatformRole" AS ENUM ('SUPER_ADMIN', 'COMMERCIAL_SUPPORT', 'FINANCE_APPROVER');

ALTER TABLE "PlatformIdentity"
  ADD COLUMN "role" "PlatformRole" NOT NULL DEFAULT 'SUPER_ADMIN',
  ADD COLUMN "mfaSecretEncrypted" VARCHAR(512);

CREATE TABLE "PlatformAuthSession" (
  "id" UUID NOT NULL,
  "identityId" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformAuthSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlatformAuditEvent" (
  "id" UUID NOT NULL,
  "actorId" UUID,
  "action" VARCHAR(100) NOT NULL,
  "targetType" VARCHAR(80) NOT NULL,
  "targetId" VARCHAR(120),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PlatformAuthSession_identityId_revokedAt_expiresAt_idx" ON "PlatformAuthSession"("identityId", "revokedAt", "expiresAt");
CREATE INDEX "PlatformAuditEvent_createdAt_idx" ON "PlatformAuditEvent"("createdAt");
CREATE INDEX "PlatformAuditEvent_actorId_createdAt_idx" ON "PlatformAuditEvent"("actorId", "createdAt");

ALTER TABLE "PlatformAuthSession" ADD CONSTRAINT "PlatformAuthSession_identityId_fkey" FOREIGN KEY ("identityId") REFERENCES "PlatformIdentity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlatformAuditEvent" ADD CONSTRAINT "PlatformAuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "PlatformIdentity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
