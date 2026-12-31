import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformPartnershipFinanceService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async overview() {
    const [agreements, expenses, snapshots] = await Promise.all([
      this.prisma.platformPartnershipAgreement.findMany({ orderBy: [{ version: "desc" }], take: 100 }),
      this.prisma.platformExpense.findMany({ orderBy: [{ spentAt: "desc" }], take: 200 }),
      this.prisma.platformFinanceSnapshot.findMany({ orderBy: [{ periodEnd: "desc" }], take: 100, include: { distributions: { orderBy: { createdAt: "desc" } } } }),
    ]);
    return { data: { agreements, expenses, snapshots } };
  }
  async proposeAgreement(actorId: string, input: { partnerOneName: string; partnerOneShareBps: number; partnerTwoName: string; partnerTwoShareBps: number; termsSummary: string; signedCopyReference?: string | undefined; effectiveAt: string }) {
    const last = await this.prisma.platformPartnershipAgreement.findFirst({ orderBy: { version: "desc" }, select: { version: true } });
    const data = await this.prisma.platformPartnershipAgreement.create({ data: { partnerOneName: input.partnerOneName, partnerOneShareBps: input.partnerOneShareBps, partnerTwoName: input.partnerTwoName, partnerTwoShareBps: input.partnerTwoShareBps, termsSummary: input.termsSummary, ...(input.signedCopyReference ? { signedCopyReference: input.signedCopyReference } : {}), version: (last?.version ?? 0) + 1, effectiveAt: new Date(input.effectiveAt), createdById: actorId } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "PARTNERSHIP_AGREEMENT_PROPOSED", targetType: "PlatformPartnershipAgreement", targetId: data.id, metadata: { version: data.version, partnerOneShareBps: data.partnerOneShareBps, partnerTwoShareBps: data.partnerTwoShareBps } } });
    return { data };
  }
  async reviewAgreement(actorId: string, id: string, status: "APPROVED" | "REJECTED") {
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformPartnershipAgreement.findUnique({ where: { id } });
      if (!item || item.status !== "DRAFT") throw new ConflictException({ code: "AGREEMENT_NOT_PENDING" });
      if (item.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this agreement." });
      const changed = await tx.platformPartnershipAgreement.updateMany({ where: { id, status: "DRAFT" }, data: { status, reviewedById: actorId, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "AGREEMENT_NOT_PENDING" });
      const reviewed = await tx.platformPartnershipAgreement.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `PARTNERSHIP_AGREEMENT_${reviewed.status}`, targetType: "PlatformPartnershipAgreement", targetId: id, metadata: { version: reviewed.version } } });
      return reviewed;
    });
    return { data };
  }
  async submitExpense(actorId: string, input: { category: string; description: string; amount: number; spentAt: string; evidenceRef?: string | undefined }) {
    const data = await this.prisma.$transaction(async (tx) => {
      const expense = await tx.platformExpense.create({ data: { category: input.category, description: input.description, amount: input.amount, spentAt: new Date(input.spentAt), createdById: actorId, ...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "PLATFORM_EXPENSE_SUBMITTED", targetType: "PlatformExpense", targetId: expense.id, metadata: { category: expense.category, amount: String(expense.amount) } } });
      return expense;
    });
    return { data };
  }
  async reviewExpense(actorId: string, id: string, status: "APPROVED" | "REJECTED", reviewNote: string) {
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformExpense.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "EXPENSE_NOT_PENDING" });
      if (item.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this expense." });
      const updated = await tx.platformExpense.updateMany({ where: { id, status: "PENDING" }, data: { status, reviewNote, reviewedById: actorId, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "EXPENSE_NOT_PENDING" });
      const reviewed = await tx.platformExpense.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `PLATFORM_EXPENSE_${reviewed.status}`, targetType: "PlatformExpense", targetId: id, metadata: { amount: String(reviewed.amount), reviewNote: reviewed.reviewNote } } });
      return reviewed;
    });
    return { data };
  }
  async createSnapshot(actorId: string, periodStart: string, periodEnd: string) {
    const start = new Date(periodStart); const end = new Date(periodEnd);
    const agreement = await this.prisma.platformPartnershipAgreement.findFirst({ where: { status: "APPROVED", effectiveAt: { lte: start } }, orderBy: [{ effectiveAt: "desc" }, { version: "desc" }] });
    if (!agreement) throw new BadRequestException({ code: "APPROVED_PARTNERSHIP_REQUIRED" });
    try {
      const data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformPartnershipAgreement" WHERE "id" = ${agreement.id}::uuid FOR UPDATE`;
        const overlapping = await tx.platformFinanceSnapshot.findFirst({ where: { agreementId: agreement.id, status: { in: ["PENDING", "APPROVED"] }, periodStart: { lt: end }, periodEnd: { gt: start } }, select: { id: true } });
        if (overlapping) throw new ConflictException({ code: "FINANCE_PERIOD_OVERLAPS", message: "A pending or approved snapshot already covers part of this period." });
        const [collected, refunds, expenses] = await Promise.all([
          tx.platformPaymentApproval.aggregate({ where: { status: "APPROVED", receivedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
          tx.platformRefundApproval.aggregate({ where: { status: "APPROVED", reviewedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
          tx.platformExpense.aggregate({ where: { status: "APPROVED", spentAt: { gte: start, lt: end } }, _sum: { amount: true } }),
        ]);
        const collectedAmount = Number(collected._sum.amount ?? 0); const refundAmount = Number(refunds._sum.amount ?? 0); const expenseAmount = Number(expenses._sum.amount ?? 0);
        const distributableAmount = Number((collectedAmount - refundAmount - expenseAmount).toFixed(2));
        const partnerOneAmount = Number((distributableAmount * agreement.partnerOneShareBps / 10000).toFixed(2));
        const partnerTwoAmount = Number((distributableAmount - partnerOneAmount).toFixed(2));
        const snapshot = await tx.platformFinanceSnapshot.create({ data: { agreementId: agreement.id, periodStart: start, periodEnd: end, collectedAmount, refundAmount, expenseAmount, distributableAmount, partnerOneAmount, partnerTwoAmount, createdById: actorId } });
        await tx.platformAuditEvent.create({ data: { actorId, action: "PLATFORM_FINANCE_SNAPSHOT_CREATED", targetType: "PlatformFinanceSnapshot", targetId: snapshot.id, metadata: { periodStart: start.toISOString(), periodEnd: end.toISOString(), agreementVersion: agreement.version } } });
        return snapshot;
      }, { isolationLevel: "Serializable" });
      return { data };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "FINANCE_SNAPSHOT_CONFLICT", message: "The period is already recorded or another reconciliation was created. Refresh and review it." });
      throw error;
    }
  }
  async reviewSnapshot(actorId: string, id: string, status: "APPROVED" | "REJECTED") {
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformFinanceSnapshot.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "SNAPSHOT_NOT_PENDING" });
      if (item.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this snapshot." });
      const changed = await tx.platformFinanceSnapshot.updateMany({ where: { id, status: "PENDING" }, data: { status, reviewedById: actorId, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "SNAPSHOT_NOT_PENDING" });
      const reviewed = await tx.platformFinanceSnapshot.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `PLATFORM_FINANCE_SNAPSHOT_${reviewed.status}`, targetType: "PlatformFinanceSnapshot", targetId: id, metadata: { distributableAmount: String(reviewed.distributableAmount) } } });
      return reviewed;
    });
    return { data };
  }
  async recordDistribution(actorId: string, snapshotId: string, input: { partnerName: string; amount: number; reference: string; distributedAt: string }) {
    try {
      const data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformFinanceSnapshot" WHERE "id" = ${snapshotId}::uuid FOR UPDATE`;
        const snapshot = await tx.platformFinanceSnapshot.findUnique({ where: { id: snapshotId }, include: { agreement: true } });
        if (!snapshot || snapshot.status !== "APPROVED") throw new ConflictException({ code: "APPROVED_SNAPSHOT_REQUIRED" });
        const partnerTarget = input.partnerName === snapshot.agreement.partnerOneName ? Number(snapshot.partnerOneAmount) : input.partnerName === snapshot.agreement.partnerTwoName ? Number(snapshot.partnerTwoAmount) : null;
        if (partnerTarget === null) throw new BadRequestException({ code: "PARTNER_NOT_IN_AGREEMENT" });
        const prior = await tx.platformDistribution.aggregate({ where: { snapshotId, partnerName: input.partnerName, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
        if (Number(prior._sum.amount ?? 0) + input.amount > partnerTarget) throw new ConflictException({ code: "DISTRIBUTION_EXCEEDS_APPROVED_SHARE", message: "Recorded and pending distributions cannot exceed the approved partner share." });
        const distribution = await tx.platformDistribution.create({ data: { snapshotId, partnerName: input.partnerName, amount: input.amount, reference: input.reference, distributedAt: new Date(input.distributedAt), createdById: actorId } });
        await tx.platformAuditEvent.create({ data: { actorId, action: "PARTNER_DISTRIBUTION_RECORDED", targetType: "PlatformDistribution", targetId: distribution.id, metadata: { snapshotId, partnerName: distribution.partnerName, amount: String(distribution.amount), reference: distribution.reference } } });
        return distribution;
      }, { isolationLevel: "Serializable" });
      return { data };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "DISTRIBUTION_CONFLICT", message: "The distribution reference was already recorded or the partner balance changed. Refresh and try again." });
      throw error;
    }
  }
  async reviewDistribution(actorId: string, id: string, status: "APPROVED" | "REJECTED", reviewNote: string) {
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformDistribution.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "DISTRIBUTION_NOT_PENDING" });
      if (item.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must verify the external distribution record." });
      const changed = await tx.platformDistribution.updateMany({ where: { id, status: "PENDING" }, data: { status, reviewNote, reviewedById: actorId, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "DISTRIBUTION_NOT_PENDING" });
      const reviewed = await tx.platformDistribution.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `PARTNER_DISTRIBUTION_${reviewed.status}`, targetType: "PlatformDistribution", targetId: id, metadata: { amount: String(reviewed.amount), reference: reviewed.reference, reviewNote: reviewed.reviewNote } } });
      return reviewed;
    });
    return { data };
  }
}
