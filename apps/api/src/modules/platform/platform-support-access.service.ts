import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformSupportAccessService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    await this.prisma.platformSupportGrant.updateMany({ where: { status: "APPROVED", expiresAt: { lte: new Date() } }, data: { status: "EXPIRED" } });
    const data = await this.prisma.platformSupportGrant.findMany({ orderBy: { requestedAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true, status: true } });
    const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  async request(actorId: string, tenantId: string, reason: string) {
    if (!await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const data = await this.prisma.platformSupportGrant.create({ data: { tenantId, reason, requestedById: actorId } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SUPPORT_ACCESS_REQUESTED", targetType: "PlatformSupportGrant", targetId: data.id, metadata: { tenantId, reason } } });
    return { data };
  }

  async decide(actorId: string, id: string, action: "APPROVE" | "REJECT" | "REVOKE", reason?: string) {
    const current = await this.prisma.platformSupportGrant.findUnique({ where: { id } });
    if (!current) throw new BadRequestException({ code: "SUPPORT_REQUEST_NOT_FOUND" });
    if ((action === "APPROVE" || action === "REJECT") && current.status !== "PENDING") throw new ConflictException({ code: "SUPPORT_REQUEST_NOT_PENDING" });
    if (action === "REVOKE" && current.status !== "APPROVED") throw new ConflictException({ code: "SUPPORT_GRANT_NOT_ACTIVE" });
    if (action === "APPROVE" && current.requestedById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "Support access must be approved by a different operator." });
    const data = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.platformSupportGrant.updateMany({ where: { id, status: current.status }, data: action === "APPROVE" ? { status: "APPROVED", approvedById: actorId, approvedAt: new Date(), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } : action === "REJECT" ? { status: "REJECTED", approvedById: actorId, approvedAt: new Date() } : { status: "REVOKED", revokedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: action === "REVOKE" ? "SUPPORT_GRANT_NOT_ACTIVE" : "SUPPORT_REQUEST_NOT_PENDING" });
      const updated = await tx.platformSupportGrant.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `SUPPORT_ACCESS_${action}`, targetType: "PlatformSupportGrant", targetId: id, metadata: { tenantId: current.tenantId, reason: reason ?? null, expiresAt: updated.expiresAt } } });
      return updated;
    });
    return { data };
  }

  async metadata(actorId: string, id: string) {
    const grant = await this.prisma.platformSupportGrant.findFirst({ where: { id, status: "APPROVED", expiresAt: { gt: new Date() }, revokedAt: null, requestedById: actorId }, select: { tenantId: true } });
    if (!grant) throw new ForbiddenException({ code: "SUPPORT_GRANT_INACTIVE" });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: grant.tenantId }, select: { id: true, name: true, code: true, slug: true, town: true, region: true, status: true, createdAt: true, updatedAt: true } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SUPPORT_METADATA_VIEWED", targetType: "Tenant", targetId: grant.tenantId, metadata: { grantId: id, readOnly: true } } });
    return { data: tenant, access: "read-only institution metadata" };
  }
}
