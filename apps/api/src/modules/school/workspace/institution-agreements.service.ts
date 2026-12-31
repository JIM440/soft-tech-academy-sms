import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";
import { ObjectStorageService } from "../../../core/object-storage.service.js";

@Injectable()
export class InstitutionAgreementsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  async list(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => ({ data: await tx.platformAgreementDocument.findMany({ where: { tenantId }, orderBy: [{ createdAt: "desc" }], take: 100, select: { id: true, title: true, version: true, terms: true, status: true, validFrom: true, validUntil: true, createdAt: true } }) }));
  }

  async respond(tenantId: string, actorId: string, requestId: string, id: string, status: "ACCEPTED" | "REJECTED") {
    const existing = await this.prisma.withTenant(tenantId, (tx) => tx.platformAgreementDocument.findFirst({ where: { id, tenantId, status: "ISSUED", validUntil: { gt: new Date() } }, select: { id: true, version: true } }));
    if (!existing) throw new NotFoundException({ code: "ISSUED_AGREEMENT_NOT_FOUND" });
    const changed = await this.prisma.withTenant(tenantId, (tx) => tx.platformAgreementDocument.updateMany({ where: { id, tenantId, status: "ISSUED" }, data: { status, reviewedById: actorId, reviewedAt: new Date() } }));
    if (!changed.count) throw new ConflictException({ code: "AGREEMENT_RESPONSE_CONFLICT" });
    await this.prisma.withTenant(tenantId, (tx) => tx.auditEvent.create({ data: { tenantId, actorId, action: `INSTITUTION_AGREEMENT_${status}`, targetType: "PlatformAgreementDocument", targetId: id, requestId, metadata: { version: existing.version } } }));
    return { data: { id, status } };
  }

  async download(tenantId: string, actorId: string, requestId: string, id: string) {
    const agreement = await this.prisma.withTenant(tenantId, (tx) => tx.platformAgreementDocument.findFirst({ where: { id, tenantId, status: { in: ["ISSUED", "ACCEPTED"] } }, select: { assetId: true, version: true } }));
    if (!agreement) throw new NotFoundException({ code: "AGREEMENT_NOT_AVAILABLE" });
    const grant = await this.storage.issueDownloadGrant(tenantId, agreement.assetId, 300);
    if (!grant) throw new NotFoundException({ code: "AGREEMENT_FILE_NOT_AVAILABLE" });
    await this.prisma.withTenant(tenantId, (tx) => tx.auditEvent.create({ data: { tenantId, actorId, action: "INSTITUTION_AGREEMENT_DOWNLOAD_GRANTED", targetType: "PlatformAgreementDocument", targetId: id, requestId, metadata: { version: agreement.version, expiresAt: grant.expiresAt } } }));
    return { data: grant };
  }
}
