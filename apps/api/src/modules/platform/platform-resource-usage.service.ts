import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import type { Prisma } from "../../generated/prisma/client.js";

@Injectable()
export class PlatformResourceUsageService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(page: number, pageSize: number, where: Prisma.TenantWhereInput) {
    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, name: true, code: true, town: true, status: true } }),
      this.prisma.tenant.count({ where }),
    ]);
    const since = new Date(Date.now() - 30 * 86400_000);
    const data = [];
    for (let offset = 0; offset < tenants.length; offset += 10) {
      const group = await Promise.all(tenants.slice(offset, offset + 10).map(async (tenant) => {
        const [school, subscription, approvedPayments, pendingPayments] = await Promise.all([
          this.prisma.withTenant(tenant.id, async (tx) => {
            const [students, activeEnrollments, staff, activeStaff, enrollments, media, recentActivity] = await Promise.all([
              tx.student.count({ where: { tenantId: tenant.id } }),
              tx.enrollment.groupBy({ by: ["studentId"], where: { tenantId: tenant.id, status: "ACTIVE" } }),
              tx.tenantMember.count({ where: { tenantId: tenant.id } }),
              tx.tenantMember.count({ where: { tenantId: tenant.id, status: "ACTIVE" } }),
              tx.enrollment.count({ where: { tenantId: tenant.id } }),
              tx.mediaAsset.aggregate({ where: { tenantId: tenant.id }, _sum: { bytes: true }, _count: { _all: true } }),
              tx.auditEvent.count({ where: { tenantId: tenant.id, createdAt: { gte: since } } }),
            ]);
            return { students, activeStudents: activeEnrollments.length, staff, activeStaff, enrollments, uploadedFiles: media._count._all, storedBytes: String(media._sum.bytes ?? 0n), activityLast30Days: recentActivity };
          }),
          this.prisma.platformSubscription.findFirst({ where: { tenantId: tenant.id }, orderBy: [{ createdAt: "desc" }, { version: "desc" }], select: { planName: true, amount: true, currency: true, status: true, endsAt: true } }),
          this.prisma.platformPaymentApproval.aggregate({ where: { tenantId: tenant.id, status: "APPROVED" }, _sum: { amount: true }, _count: { _all: true } }),
          this.prisma.platformPaymentApproval.count({ where: { tenantId: tenant.id, status: "PENDING" } }),
        ]);
        return { ...tenant, ...school, subscription: subscription ? { ...subscription, amount: String(subscription.amount) } : null, approvedPaymentCount: approvedPayments._count._all, approvedPaymentAmount: String(approvedPayments._sum.amount ?? 0), pendingPaymentCount: pendingPayments };
      }));
      data.push(...group);
    }
    return { data, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), periodDays: 30 };
  }
}
