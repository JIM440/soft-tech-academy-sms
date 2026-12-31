import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class SchoolAuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(tenantId: string, page: number, pageSize: number) {
    const [data, total] = await this.prisma.withTenant(tenantId, async (tx) => Promise.all([
      tx.auditEvent.findMany({ where: { tenantId }, select: { id: true, action: true, targetType: true, targetId: true, reason: true, metadata: true, actorId: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
      tx.auditEvent.count({ where: { tenantId } }),
    ]));
    return { data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }
}
