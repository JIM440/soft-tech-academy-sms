import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import type { Prisma } from "../../generated/prisma/client.js";

@Injectable()
export class PlatformInstitutionsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(page: number, pageSize: number, where: Prisma.TenantWhereInput) {
    const [items, total] = await Promise.all([
      this.prisma.tenant.findMany({ where, orderBy: [{ createdAt: "desc" }, { name: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, name: true, code: true, slug: true, town: true, region: true, status: true, listedPublicly: true, verifiedAt: true, createdAt: true } }),
      this.prisma.tenant.count({ where }),
    ]);
    return { data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
  async update(actorId: string, id: string, input: { status: "PENDING" | "ACTIVE" | "SUSPENDED" | "ARCHIVED"; verified: boolean; listedPublicly: boolean; reason?: string | undefined }) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const existing = await tx.tenant.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
      if (!existing) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
      const tenant = await tx.tenant.update({ where: { id }, data: { status: input.status, listedPublicly: input.listedPublicly, verifiedAt: input.verified ? new Date() : null, verifiedById: input.verified ? actorId : null, verificationNote: input.reason ?? null } });
      if (input.status === "ACTIVE") {
        const priorCoverage = await tx.platformSubscription.findFirst({ where: { tenantId: id }, select: { id: true } });
        if (!priorCoverage) { const startsAt = new Date(); await tx.platformSubscription.create({ data: { tenantId: id, planName: "Activation trial", amount: 0, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 86400_000), status: "TRIAL", createdById: actorId } }); }
      }
      await tx.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_CONTROL_UPDATED", targetType: "Tenant", targetId: id, metadata: { fromStatus: existing.status, status: tenant.status, verified: Boolean(tenant.verifiedAt), listedPublicly: tenant.listedPublicly, reason: input.reason ?? null } } });
      return tenant;
    });
    return { data: { id: result.id, name: result.name, code: result.code, slug: result.slug, town: result.town, region: result.region, status: result.status, listedPublicly: result.listedPublicly, verifiedAt: result.verifiedAt, createdAt: result.createdAt } };
  }
  async create(actorId: string, input: { name: string; code: string; slug: string; town: string; region: string; division: string }) {
    const duplicate = await this.prisma.tenant.findFirst({ where: { OR: [{ code: input.code }, { slug: input.slug }] }, select: { id: true } });
    if (duplicate) throw new ConflictException({ code: "INSTITUTION_IDENTIFIER_IN_USE", message: "That institution code or public slug is already in use." });
    const tenant = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tenant.create({ data: { ...input, status: "PENDING", listedPublicly: false } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_ONBOARDED", targetType: "Tenant", targetId: created.id, metadata: { code: created.code, slug: created.slug, status: created.status } } });
      return created;
    });
    return { data: { id: tenant.id, name: tenant.name, code: tenant.code, slug: tenant.slug, town: tenant.town, region: tenant.region, status: tenant.status, listedPublicly: tenant.listedPublicly, verifiedAt: tenant.verifiedAt, createdAt: tenant.createdAt } };
  }
}
