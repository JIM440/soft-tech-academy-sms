import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { PrismaService } from "./prisma.service.js";

type ResourceType = "image" | "video" | "raw";
const maxBytes = 20 * 1024 * 1024;
const allowedMime: Record<ResourceType, ReadonlySet<string>> = {
  image: new Set(["image/jpeg", "image/png", "image/webp"]),
  video: new Set(["video/mp4", "video/webm"]),
  raw: new Set(["application/pdf", "text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
};
const fileExtension: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "application/pdf": "pdf", "text/csv": "csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx" };
const purposes = new Set(["school-logo", "campus-cover", "student-portrait", "report-card", "transcript", "payment-evidence", "import", "export", "contract"]);

@Injectable()
export class CloudinaryMediaService {
  private readonly configured: boolean;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (cloudName && apiKey && apiSecret) {
      cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
      this.configured = true;
    } else {
      this.configured = false;
    }
  }

  private requireProvider() {
    if (!this.configured) throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "Media storage is not configured." });
  }

  private upload(buffer: Buffer, tenantId: string, purpose: string, resourceType: ResourceType) {
    const cloudinaryPublicId = `tenant/${tenantId}/${purpose}/${randomUUID()}`;
    return new Promise<{ publicId: string; bytes: number; format: string; resourceType: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        public_id: cloudinaryPublicId,
        folder: "academy-private",
        resource_type: resourceType,
        type: "authenticated",
        overwrite: false,
        unique_filename: false,
        use_filename: false,
      }, (error, result) => {
        if (error || !result) { reject(error ?? new Error("Cloudinary returned no upload result")); return; }
        resolve({ publicId: result.public_id, bytes: result.bytes, format: result.format, resourceType: result.resource_type });
      });
      stream.end(buffer);
    });
  }

  async uploadPrivate(input: { tenantId: string; purpose: string; mimeType: string; resourceType: ResourceType; buffer: Buffer }) {
    this.requireProvider();
    if (!purposes.has(input.purpose) || !allowedMime[input.resourceType].has(input.mimeType) || input.buffer.byteLength === 0 || input.buffer.byteLength > maxBytes) {
      throw new TypeError("Unsupported media type, purpose, or payload size");
    }
    const result = await this.upload(input.buffer, input.tenantId, input.purpose, input.resourceType);
    const checksum = createHash("sha256").update(input.buffer).digest("hex");
    try {
      const asset = await this.prisma.withTenant(input.tenantId, (tx) => tx.mediaAsset.create({ data: {
        tenantId: input.tenantId,
        cloudinaryPublicId: result.publicId,
        resourceType: result.resourceType,
        mimeType: input.mimeType,
        bytes: BigInt(result.bytes),
        checksum,
        visibility: "AUTHENTICATED",
        purpose: input.purpose,
      }, select: { id: true, resourceType: true, mimeType: true, bytes: true, visibility: true, purpose: true, createdAt: true } }));
      return { ...asset, bytes: asset.bytes.toString() };
    } catch (error) {
      await cloudinary.uploader.destroy(result.publicId, { resource_type: input.resourceType, type: "authenticated", invalidate: true }).catch(() => undefined);
      throw error;
    }
  }

  async issueDownloadGrant(tenantId: string, assetId: string, ttlSeconds = 300) {
    this.requireProvider();
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 30 || ttlSeconds > 900) throw new RangeError("Download grant must expire within 30 to 900 seconds");
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, visibility: { in: ["PRIVATE", "AUTHENTICATED"] } }, select: { cloudinaryPublicId: true, resourceType: true, mimeType: true } }));
    if (!asset) return null;
    const format = fileExtension[asset.mimeType];
    if (!format) throw new TypeError("Stored asset has no supported download format");
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    const url = cloudinary.utils.private_download_url(asset.cloudinaryPublicId, format, { resource_type: asset.resourceType, type: "authenticated", expires_at: expiresAt });
    return { url, expiresAt: new Date(expiresAt * 1000).toISOString() };
  }
}
