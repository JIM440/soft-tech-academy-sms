CREATE TABLE "TeacherPasswordResetOtp" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "codeHash" VARCHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TeacherPasswordResetOtp_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TeacherPasswordResetOtp_tenantId_memberId_createdAt_idx" ON "TeacherPasswordResetOtp"("tenantId", "memberId", "createdAt");
ALTER TABLE "TeacherPasswordResetOtp" ADD CONSTRAINT "TeacherPasswordResetOtp_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeacherPasswordResetOtp" ADD CONSTRAINT "TeacherPasswordResetOtp_tenantId_memberId_fkey" FOREIGN KEY ("tenantId", "memberId") REFERENCES "TenantMember"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
