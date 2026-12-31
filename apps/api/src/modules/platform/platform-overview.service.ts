import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import { PlatformActivityService } from "./platform-activity.service.js";

@Injectable()
export class PlatformOverviewService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(PlatformActivityService) private readonly activityService: PlatformActivityService) {}

  async get() {
    const now = new Date();
    const approaching = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [tenantHistory, operatorHistory, tenantBaseline, operatorBaseline] = await Promise.all([
      this.prisma.tenant.findMany({ where: { createdAt: { gte: historyStart } }, select: { createdAt: true } }),
      this.prisma.platformIdentity.findMany({ where: { createdAt: { gte: historyStart } }, select: { createdAt: true } }),
      this.prisma.tenant.count({ where: { createdAt: { lt: historyStart } } }),
      this.prisma.platformIdentity.count({ where: { createdAt: { lt: historyStart } } }),
    ]);
    const growth = Array.from({ length: 6 }, (_, offset) => {
      const monthStart = new Date(Date.UTC(historyStart.getUTCFullYear(), historyStart.getUTCMonth() + offset, 1));
      const monthEnd = new Date(Date.UTC(historyStart.getUTCFullYear(), historyStart.getUTCMonth() + offset + 1, 1));
      return {
        month: monthStart.toLocaleString("en", { month: "short", timeZone: "UTC" }),
        institutions: tenantBaseline + tenantHistory.filter(({ createdAt }) => createdAt < monthEnd).length,
        platformAdmins: operatorBaseline + operatorHistory.filter(({ createdAt }) => createdAt < monthEnd).length,
      };
    });
    const activeTenantIds = await this.prisma.tenant.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
    let activeEnrollments = 0; let activeTeachers = 0;
    for (let offset = 0; offset < activeTenantIds.length; offset += 10) {
      const counts = await Promise.all(activeTenantIds.slice(offset, offset + 10).map(async ({ id }) => {
        const [students, teachers] = await this.prisma.withTenant(id, async (tx) => Promise.all([
          tx.enrollment.groupBy({ by: ["studentId"], where: { tenantId: id, status: "ACTIVE" } }),
          tx.tenantMember.count({ where: { tenantId: id, role: "TEACHER", status: "ACTIVE" } }),
        ]));
        return { students: students.length, teachers };
      }));
      activeEnrollments += counts.reduce((sum, item) => sum + item.students, 0);
      activeTeachers += counts.reduce((sum, item) => sum + item.teachers, 0);
    }
    const [institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, pendingPayments, expiringSubscriptions, overdueSubscriptions, recentActivity] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { status: "ACTIVE" } }),
      this.prisma.tenant.count({ where: { status: "PENDING" } }),
      this.prisma.introductoryOfferRequest.count({ where: { status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } } }),
      this.prisma.introductoryOfferRequest.count(),
      this.prisma.platformPaymentApproval.count({ where: { status: "PENDING" } }),
      this.prisma.platformSubscription.count({ where: { status: "ACTIVE", endsAt: { gt: now, lte: approaching } } }),
      this.prisma.platformSubscription.count({ where: { status: "ACTIVE", endsAt: { lte: now } } }),
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { actor: { select: { fullName: true, email: true } } } }),
    ]);
    return { data: { institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, activeEnrollments, activeTeachers, pendingPayments, expiringSubscriptions, overdueSubscriptions, recentActivity: await this.activityService.withNames(recentActivity), growth } };
  }

}
