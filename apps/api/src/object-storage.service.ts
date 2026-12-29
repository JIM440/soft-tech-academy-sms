import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { PrismaService } from "./prisma.service.js";

type ResourceType = "image" | "video" | "raw";
const maxBytes = 20 * 1024 * 1024;
const allowedMime: Record<ResourceType, ReadonlySet<string>> = {
  image: new Set(["image/jpeg", "image/png", "image/webp"]),
  video: new Set(["video/mp4", "video/webm"]),
  raw: new Set(["application/pdf", "text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
};
const fileExtension: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "application/pdf": "pdf", "text/csv": "csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx" };
const purposes = new Set(["school-logo", "campus-cover", "student-portrait", "report-card", "transcript", "payment-evidence", "school-document", "import", "export", "contract"]);
const bucket = process.env.NEON_STORAGE_BUCKET ?? "academy-private";

@Injectable()
export class ObjectStorageService {
  private readonly client: S3Client | null;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    const endpoint = process.env.AWS_ENDPOINT_URL_S3;
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    const region = process.env.AWS_REGION;
    this.client = endpoint && accessKeyId && secretAccessKey && region
      ? new S3Client({ endpoint, region, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } })
      : null;
  }

  private requireClient() {
    if (!this.client) throw new ServiceUnavailableException({ code: "MEDIA_STORAGE_UNAVAILABLE", message: "Object storage is not configured." });
    return this.client;
  }

  async uploadPrivate(input: { tenantId: string; purpose: string; mimeType: string; resourceType: ResourceType; buffer: Buffer; originalName?: string }) {
    const client = this.requireClient();
    const extension = fileExtension[input.mimeType];
    if (!purposes.has(input.purpose) || !allowedMime[input.resourceType].has(input.mimeType) || !extension || input.buffer.byteLength === 0 || input.buffer.byteLength > maxBytes) {
      throw new TypeError("Unsupported media type, purpose, or payload size");
    }

    const objectKey = `tenant/${input.tenantId}/${input.purpose}/${randomUUID()}.${extension}`;
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: objectKey, Body: input.buffer, ContentType: input.mimeType }));
    const checksum = createHash("sha256").update(input.buffer).digest("hex");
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
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey })).catch(() => undefined);
      throw error;
    }
  }

  async deletePrivate(tenantId: string, assetId: string) {
    const client = this.requireClient();
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, purpose: "school-document" }, select: { id: true, objectKey: true } }));
    if (!asset) return false;
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: asset.objectKey }));
    await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.delete({ where: { tenantId_id: { tenantId, id: asset.id } } }));
    return true;
  }

  async issueDownloadGrant(tenantId: string, assetId: string, ttlSeconds = 300) {
    const client = this.requireClient();
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 30 || ttlSeconds > 900) throw new RangeError("Download grant must expire within 30 to 900 seconds");
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId, id: assetId, visibility: { in: ["PRIVATE", "AUTHENTICATED"] } }, select: { objectKey: true, mimeType: true } }));
    if (!asset) return null;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const url = await getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: asset.objectKey, ResponseContentType: asset.mimeType }), { expiresIn: ttlSeconds });
    return { url, expiresAt: expiresAt.toISOString() };
  }
}
