ALTER TABLE "MediaAsset" RENAME COLUMN "cloudinaryPublicId" TO "objectKey";
ALTER INDEX "MediaAsset_cloudinaryPublicId_key" RENAME TO "MediaAsset_objectKey_key";
