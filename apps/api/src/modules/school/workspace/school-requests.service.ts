import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

type RequestStatus = "OPEN" | "IN_REVIEW" | "RESOLVED";

@Injectable()
export class SchoolRequestsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    const data = await this.prisma.withTenant(tenantId, (tx) => tx.schoolRequest.findMany({ where: { tenantId }, select: { id: true, title: true, description: true, status: true, createdBy: true, updatedBy: true, createdAt: true, updatedAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 }));
    return { data };
  }

  async create(tenantId: string, actorId: string, requestId: string, input: { title: string; description?: string | undefined }) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const data = await tx.schoolRequest.create({ data: { tenantId, title: input.title, ...(input.description ? { description: input.description } : {}), createdBy: actorId }, select: { id: true, title: true, description: true, status: true, createdBy: true, createdAt: true, updatedAt: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "SCHOOL_REQUEST_CREATED", targetType: "SchoolRequest", targetId: data.id, requestId } });
      return { data };
    });
  }

  async update(tenantId: string, actorId: string, requestId: string, id: string, status: RequestStatus) {
    const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const result = await tx.schoolRequest.updateMany({ where: { id, tenantId }, data: { status, updatedBy: actorId } });
      if (result.count !== 1) throw new NotFoundException({ code: "REQUEST_NOT_FOUND" });
      const updated = await tx.schoolRequest.findUniqueOrThrow({ where: { tenantId_id: { tenantId, id } }, select: { id: true, status: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "SCHOOL_REQUEST_STATUS_CHANGED", targetType: "SchoolRequest", targetId: id, requestId, metadata: { status: updated.status } } });
      return updated;
    });
    return { data };
  }
}
