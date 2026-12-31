import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformServiceRequestsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(page: number, pageSize: number, status?: "OPEN" | "IN_REVIEW" | "RESOLVED", query = "") {
    const tenants = await this.prisma.tenant.findMany({ select: { id: true, name: true, code: true, status: true } });
    const results: { id: string; tenantId: string; tenant: { id: string; name: string; code: string; status: string }; title: string; description: string | null; status: string; createdAt: Date; updatedAt: Date }[] = [];
    for (let offset = 0; offset < tenants.length; offset += 10) {
      const group = await Promise.all(tenants.slice(offset, offset + 10).map(async (tenant) => {
        const data = await this.prisma.withTenant(tenant.id, (tx) => tx.schoolRequest.findMany({ where: { tenantId: tenant.id, ...(status ? { status } : {}), ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" } }, { description: { contains: query, mode: "insensitive" } }] } : {}) }, orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }], take: 200 }));
        return data.map((item) => ({ id: item.id, tenantId: item.tenantId, tenant, title: item.title, description: item.description, status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt }));
      }));
      results.push(...group.flat());
    }
    const sorted = results.sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()).slice(0, 200);
    return { data: sorted.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: sorted.length, totalPages: Math.max(1, Math.ceil(sorted.length / pageSize)) };
  }
  async update(actorId: string, tenantId: string, id: string, status: "OPEN" | "IN_REVIEW" | "RESOLVED") {
    const current = await this.prisma.withTenant(tenantId, (tx) => tx.schoolRequest.findFirst({ where: { id, tenantId }, select: { id: true, tenantId: true, title: true, status: true } }));
    if (!current) throw new BadRequestException({ code: "SERVICE_REQUEST_NOT_FOUND" });
    const updated = await this.prisma.withTenant(tenantId, (tx) => tx.schoolRequest.update({ where: { tenantId_id: { tenantId, id } }, data: { status } }));
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SCHOOL_SERVICE_REQUEST_STATUS_CHANGED", targetType: "SchoolRequest", targetId: id, metadata: { tenantId: current.tenantId, title: current.title, fromStatus: current.status, status: updated.status } } });
    return { data: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } };
  }
}
