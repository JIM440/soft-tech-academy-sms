CREATE TABLE "SyncOperation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenantId" UUID NOT NULL,
    "operationId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SyncOperation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SyncOperation_tenantId_operationId_key" ON "SyncOperation"("tenantId", "operationId");
CREATE INDEX "SyncOperation_tenantId_actorId_createdAt_idx" ON "SyncOperation"("tenantId", "actorId", "createdAt");
ALTER TABLE "SyncOperation" ADD CONSTRAINT "SyncOperation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SyncOperation" ADD CONSTRAINT "SyncOperation_tenantId_actorId_fkey" FOREIGN KEY ("tenantId", "actorId") REFERENCES "TenantMember"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
