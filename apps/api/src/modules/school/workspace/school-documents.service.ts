import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";
import { ObjectStorageService } from "../../../core/object-storage.service.js";

@Injectable()
export class SchoolDocumentsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  async list(tenantId: string) {
    const data = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findMany({ where: { tenantId, purpose: "school-document" }, select: { id: true, originalName: true, mimeType: true, bytes: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 }));
    return { data: data.map((asset) => ({ ...asset, bytes: asset.bytes.toString() })) };
  }

  async upload(input: { tenantId: string; actorId: string; requestId: string; fileName: string; mimeType: "application/pdf" | "text/csv" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; buffer: Buffer }) {
    const asset = await this.storage.uploadPrivate({ tenantId: input.tenantId, purpose: "school-document", mimeType: input.mimeType, resourceType: "raw", originalName: input.fileName, buffer: input.buffer });
    await this.prisma.withTenant(input.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: input.tenantId, actorId: input.actorId, action: "SCHOOL_DOCUMENT_UPLOADED", targetType: "MediaAsset", targetId: asset.id, requestId: input.requestId, metadata: { mimeType: asset.mimeType, bytes: asset.bytes } } }));
    return { data: asset };
  }

  async download(tenantId: string, assetId: string) {
    const exists = await this.prisma.withTenant(tenantId, (tx) => tx.mediaAsset.findFirst({ where: { id: assetId, tenantId, purpose: "school-document" }, select: { id: true } }));
    if (!exists) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    const grant = await this.storage.issueDownloadGrant(tenantId, assetId, 300);
    if (!grant) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    return { data: grant };
  }

  async delete(tenantId: string, actorId: string, requestId: string, assetId: string) {
    const deleted = await this.storage.deletePrivate(tenantId, assetId);
    if (!deleted) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    await this.prisma.withTenant(tenantId, (tx) => tx.auditEvent.create({ data: { tenantId, actorId, action: "SCHOOL_DOCUMENT_DELETED", targetType: "MediaAsset", targetId: assetId, requestId } }));
    return { data: { id: assetId, deleted: true } };
  }
}
