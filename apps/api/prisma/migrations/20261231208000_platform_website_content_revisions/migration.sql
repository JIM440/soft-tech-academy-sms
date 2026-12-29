CREATE TABLE "PlatformWebsiteContentRevision" (
    "id" UUID NOT NULL,
    "websiteContentId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "WebsiteContentStatus" NOT NULL,
    "position" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "changedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformWebsiteContentRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformWebsiteContentRevision_websiteContentId_version_key"
ON "PlatformWebsiteContentRevision"("websiteContentId", "version");

CREATE INDEX "PlatformWebsiteContentRevision_websiteContentId_createdAt_idx"
ON "PlatformWebsiteContentRevision"("websiteContentId", "createdAt");

ALTER TABLE "PlatformWebsiteContentRevision"
ADD CONSTRAINT "PlatformWebsiteContentRevision_websiteContentId_fkey"
FOREIGN KEY ("websiteContentId") REFERENCES "PlatformWebsiteContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "PlatformWebsiteContentRevision" (
    "id", "websiteContentId", "version", "status", "position", "payload", "changedById", "createdAt"
)
SELECT gen_random_uuid(), "id", "version", "status", "position", "payload", "updatedById", "updatedAt"
FROM "PlatformWebsiteContent";
