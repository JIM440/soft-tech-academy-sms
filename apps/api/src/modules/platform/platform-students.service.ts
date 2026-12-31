import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformStudentsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(tenantId: string, page: number, pageSize: number, query: string, status?: "ACTIVE" | "ARCHIVED" | "GRADUATED") {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, code: true } });
    if (!tenant) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const where = { tenantId, ...(status ? { lifecycleStatus: status } : {}), ...(query ? { OR: [{ givenName: { contains: query, mode: "insensitive" as const } }, { familyName: { contains: query, mode: "insensitive" as const } }, { matricule: { contains: query, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await this.prisma.withTenant(tenantId, async (tx) => Promise.all([
      tx.student.findMany({ where, orderBy: [{ familyName: "asc" }, { givenName: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, matricule: true, givenName: true, familyName: true, lifecycleStatus: true, enrollments: { orderBy: { version: "desc" }, take: 1, select: { schoolClass: { select: { name: true } }, academicYear: { select: { name: true } } } } } }),
      tx.student.count({ where }),
    ]));
    return { institution: tenant, data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
  async update(actorId: string, tenantId: string, id: string, lifecycleStatus: "ACTIVE" | "ARCHIVED" | "GRADUATED") {
    const before = await this.prisma.withTenant(tenantId, (tx) => tx.student.findFirst({ where: { tenantId, id }, select: { id: true, matricule: true, lifecycleStatus: true } }));
    if (!before) throw new BadRequestException({ code: "STUDENT_NOT_FOUND" });
    const changed = await this.prisma.withTenant(tenantId, (tx) => tx.student.updateMany({ where: { tenantId, id }, data: { lifecycleStatus } }));
    if (!changed.count) throw new BadRequestException({ code: "STUDENT_NOT_FOUND" });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "STUDENT_LIFECYCLE_STATUS_CHANGED", targetType: "Student", targetId: id, metadata: { tenantId, matricule: before.matricule, fromStatus: before.lifecycleStatus, status: lifecycleStatus } } });
    return { data: { id, lifecycleStatus } };
  }
}
