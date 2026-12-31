import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { v2 as cloudinary } from "cloudinary";
import { createHash, randomUUID } from "node:crypto";
import { PrismaService } from "../prisma.service.js";

type ResourceType = "image" | "video" | "raw";
const maxBytes = 20 * 1024 * 1024;
const allowedMime: Record<ResourceType, ReadonlySet<string>> = {
  image: new Set(["image/jpeg", "image/png", "image/webp"]),
  video: new Set(["video/mp4", "video/webm"]),
  raw: new Set(["application/pdf", "application/zip", "text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
};
const fileExtension: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "application/pdf": "pdf", "application/zip": "zip", "text/csv": "csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx" };
const purposes = new Set(["school-logo", "campus-cover", "student-portrait", "report-card", "transcript", "payment-evidence", "school-document", "import", "export", "contract"]);
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const cloudApiKey = process.env.CLOUDINARY_API_KEY;
const cloudApiSecret = process.env.CLOUDINARY_API_SECRET;
const cloudinaryEnabled = Boolean(cloudName && cloudApiKey && cloudApiSecret);
if (cloudName && cloudApiKey && cloudApiSecret) cloudinary.config({ cloud_name: cloudName, api_key: cloudApiKey, api_secret: cloudApiSecret, secure: true });
const cloudinaryPrefix = "cloudinary:";

function parseCloudinaryKey(objectKey: string): { resourceType: ResourceType; publicId: string } | null {
  const match = /^cloudinary:(image|video|raw):(.+)$/.exec(objectKey);
  if (!match) return null;
  return { resourceType: match[1] as ResourceType, publicId: match[2]! };
}

@Injectable()
export class ObjectStorageService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private requireCloudinary() {
    if (!cloudinaryEnabled) throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "Cloudinary media storage is not configured." });
    return cloudinary;
  }

  async uploadPrivate(input: { tenantId: string; purpose: string; mimeType: string; resourceType: ResourceType; buffer: Buffer; originalName?: string }) {
    const extension = fileExtension[input.mimeType];
    if (!purposes.has(input.purpose) || !allowedMime[input.resourceType].has(input.mimeType) || !extension || input.buffer.byteLength === 0 || input.buffer.byteLength > maxBytes) {
      throw new TypeError("Unsupported media type, purpose, or payload size");
    }

    const checksum = createHash("sha256").update(input.buffer).digest("hex");
    const publicId = `tenant/${input.tenantId}/${input.purpose}/${randomUUID()}${input.resourceType === "raw" ? `.${extension}` : ""}`;
    const objectKey = `${cloudinaryPrefix}${input.resourceType}:${publicId}`;
    const dataUri = `data:${input.mimeType};base64,${input.buffer.toString("base64")}`;
    await this.requireCloudinary().uploader.upload(dataUri, {
        public_id: publicId,
        resource_type: input.resourceType,
        type: "authenticated",
        overwrite: false,
        use_filename: false,
        unique_filename: false,
        context: { tenant_id: input.tenantId, purpose: input.purpose },
      });
    try {
      const asset = await this.prisma.withTenant(input.tenantId, (tx) => tx.mediaAsset.create({ data: {
        tenantId: input.tenantId,
        objectKey,
        resourceType: input.resourceType,
        mimeType: input.mimeType,
        bytes: BigInt(input.buffer.byteLength),
        checksum,
        visibility: "AUTHENTICATED",
        purpose: input.purpose,
        ...(input.originalName ? { originalName: input.originalName.slice(0, 255) } : {}),
      }, select: { id: true, resourceType: true, mimeType: true, bytes: true, visibility: true, purpose: true, createdAt: true } }));
      return { ...asset, bytes: asset.bytes.toString() };
    } catch (error) {
      await this.requireCloudinary().uploader.destroy(publicId, { resource_type: input.resourceType, type: "authenticated", invalidate: true }).catch(() => undefined);
      throw error;
    }
  }

  async deletePrivate(tenantId: string, assetId: string) {
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, purpose: "school-document" }, select: { id: true, objectKey: true } }));
    if (!asset) return false;
    const stored = parseCloudinaryKey(asset.objectKey);
    if (!stored) throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "This asset uses an unsupported storage provider." });
    await this.requireCloudinary().uploader.destroy(stored.publicId, { resource_type: stored.resourceType, type: "authenticated", invalidate: true });
    await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.delete({ where: { tenantId_id: { tenantId, id: asset.id } } }));
    return true;
  }

  async issueDownloadGrant(tenantId: string, assetId: string, ttlSeconds = 300) {
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 30 || ttlSeconds > 900) throw new RangeError("Download grant must expire within 30 to 900 seconds");
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, visibility: { in: ["PRIVATE", "AUTHENTICATED"] } }, select: { objectKey: true, mimeType: true } }));
    if (!asset) return null;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const stored = parseCloudinaryKey(asset.objectKey);
    if (stored) {
      const extension = fileExtension[asset.mimeType];
      if (!extension) return null;
      const url = this.requireCloudinary().utils.private_download_url(stored.publicId, extension, {
        resource_type: stored.resourceType,
        type: "authenticated",
        expires_at: Math.floor(expiresAt.getTime() / 1000),
      });
      return { url, expiresAt: expiresAt.toISOString() };
    }
    throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "This asset uses an unsupported storage provider." });
  }

  async readPrivateBuffer(tenantId: string, assetId: string) {
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, visibility: { in: ["PRIVATE", "AUTHENTICATED"] }, purpose: { not: "export" } }, select: { objectKey: true, originalName: true, mimeType: true } }));
    if (!asset) return null;
    const stored = parseCloudinaryKey(asset.objectKey);
    if (stored) {
      const extension = fileExtension[asset.mimeType];
      if (!extension) return null;
      const cloud = this.requireCloudinary();
      const url = cloud.utils.private_download_url(stored.publicId, extension, { resource_type: stored.resourceType, type: "authenticated", expires_at: Math.floor(Date.now() / 1000) + 300 });
      const response = await fetch(url);
      if (!response.ok) throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_READ_FAILED", message: "Stored media could not be read." });
      return { buffer: Buffer.from(await response.arrayBuffer()), originalName: asset.originalName, mimeType: asset.mimeType };
    }
    throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "This asset uses an unsupported storage provider." });
  }
}
