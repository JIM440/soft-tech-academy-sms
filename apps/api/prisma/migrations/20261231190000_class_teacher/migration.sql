ALTER TABLE "SchoolClass" ADD COLUMN "classTeacherId" UUID;

CREATE INDEX "SchoolClass_tenantId_classTeacherId_idx" ON "SchoolClass"("tenantId", "classTeacherId");

ALTER TABLE "SchoolClass"
ADD CONSTRAINT "SchoolClass_tenantId_classTeacherId_fkey"
FOREIGN KEY ("tenantId", "classTeacherId") REFERENCES "TenantMember"("tenantId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;