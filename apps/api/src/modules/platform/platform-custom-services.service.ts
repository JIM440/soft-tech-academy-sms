import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformCustomServicesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(tenantId?: string) {
    const data = await this.prisma.platformCustomService.findMany({ where: tenantId ? { tenantId } : {}, orderBy: [{ updatedAt: "desc" }], take: 200 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, code: true, name: true } }); const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }
  async create(actorId: string, input: { tenantId: string; title: string; scope: string; notes?: string | undefined }) {
    if (!await this.prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const data = await this.prisma.platformCustomService.create({ data: { tenantId: input.tenantId, title: input.title, scope: input.scope, ...(input.notes ? { notes: input.notes } : {}), createdById: actorId, updatedById: actorId } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "CUSTOM_SERVICE_REQUESTED", targetType: "PlatformCustomService", targetId: data.id, metadata: { tenantId: data.tenantId, title: data.title } } });
    return { data };
  }
  async update(actorId: string, id: string, input: { status: "SCOPED" | "PROPOSED" | "APPROVED" | "IN_PROGRESS" | "COMPLETED" | "DECLINED" | "CANCELLED"; expectedVersion: number; amount?: number | undefined; targetAt?: string | null | undefined; notes?: string | null | undefined }) {
    const current = await this.prisma.platformCustomService.findUnique({ where: { id } });
    if (!current || current.version !== input.expectedVersion) throw new ConflictException({ code: "CUSTOM_SERVICE_VERSION_CONFLICT" });
    const allowed: Record<string, string[]> = { REQUESTED: ["SCOPED", "DECLINED", "CANCELLED"], SCOPED: ["PROPOSED", "CANCELLED"], PROPOSED: ["APPROVED", "DECLINED"], APPROVED: ["IN_PROGRESS", "CANCELLED"], IN_PROGRESS: ["COMPLETED", "CANCELLED"] };
    if (!allowed[current.status]?.includes(input.status)) throw new ConflictException({ code: "CUSTOM_SERVICE_TRANSITION_INVALID", message: `Cannot move a ${current.status.toLowerCase()} service to ${input.status.toLowerCase()}.` });
    if (input.status === "APPROVED" && current.updatedById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different operator must approve a custom-service proposal." });
    if (input.status === "PROPOSED" && (input.amount === undefined || input.targetAt === undefined || input.targetAt === null)) throw new BadRequestException({ code: "CUSTOM_SERVICE_PROPOSAL_INCOMPLETE", message: "A proposal needs a price and target date." });
    const changed = await this.prisma.platformCustomService.updateMany({ where: { id, version: input.expectedVersion }, data: { status: input.status, ...(input.amount !== undefined ? { amount: input.amount } : {}), ...(input.targetAt !== undefined ? { targetAt: input.targetAt ? new Date(input.targetAt) : null } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}), updatedById: actorId, version: { increment: 1 } } });
    if (!changed.count) throw new ConflictException({ code: "CUSTOM_SERVICE_VERSION_CONFLICT" }); const data = await this.prisma.platformCustomService.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: `CUSTOM_SERVICE_${data.status}`, targetType: "PlatformCustomService", targetId: id, metadata: { tenantId: data.tenantId, version: data.version } } }); return { data };
  }
}
