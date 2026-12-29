CREATE TABLE "PlatformSchoolAdminInvite" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "fullName" VARCHAR(160) NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "invitedById" UUID NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformSchoolAdminInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformSchoolAdminInvite_tokenHash_key" ON "PlatformSchoolAdminInvite"("tokenHash");
CREATE INDEX "PlatformSchoolAdminInvite_tenantId_email_createdAt_idx" ON "PlatformSchoolAdminInvite"("tenantId", "email", "createdAt");
CREATE INDEX "PlatformSchoolAdminInvite_expiresAt_acceptedAt_revokedAt_idx" ON "PlatformSchoolAdminInvite"("expiresAt", "acceptedAt", "revokedAt");
