import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformPaymentsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list() {
    const data = await this.prisma.platformPaymentApproval.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true } });
    const names = new Map(tenants.map((item) => [item.id, item.name]));
    return { data: data.map((item) => ({ ...item, tenantName: names.get(item.tenantId) ?? "Unknown institution" })) };
  }
  async record(actorId: string, input: { subscriptionId: string; amount: number; reference: string; receivedAt: string; evidenceNote?: string | undefined }) {
    const subscription = await this.prisma.platformSubscription.findUnique({ where: { id: input.subscriptionId }, select: { id: true, tenantId: true, amount: true, currency: true } });
    if (!subscription) throw new BadRequestException({ code: "PAYMENT_SUBSCRIPTION_MISMATCH", message: "Choose an existing institution subscription." });
    try {
      const data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformSubscription" WHERE "id" = ${subscription.id}::uuid FOR UPDATE`;
        const submitted = await tx.platformPaymentApproval.aggregate({ where: { subscriptionId: subscription.id, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
        if (Number(submitted._sum.amount ?? 0) + input.amount > Number(subscription.amount)) throw new ConflictException({ code: "PAYMENT_EXCEEDS_SUBSCRIPTION", message: "This payment evidence would exceed the subscription amount. Review existing partial payments first." });
        const duplicate = await tx.platformPaymentApproval.findUnique({ where: { tenantId_reference: { tenantId: subscription.tenantId, reference: input.reference } }, select: { id: true } });
        if (duplicate) throw new ConflictException({ code: "PAYMENT_REFERENCE_ALREADY_RECORDED", message: "That external payment reference is already recorded for this institution." });
        const payment = await tx.platformPaymentApproval.create({ data: { subscriptionId: input.subscriptionId, amount: input.amount, reference: input.reference, receivedAt: new Date(input.receivedAt), tenantId: subscription.tenantId, currency: subscription.currency, createdById: actorId, ...(input.evidenceNote ? { evidenceNote: input.evidenceNote } : {}) } });
        await tx.platformAuditEvent.create({ data: { actorId, action: "PAYMENT_EVIDENCE_SUBMITTED", targetType: "PlatformPaymentApproval", targetId: payment.id, metadata: { subscriptionId: payment.subscriptionId, amount: String(payment.amount), reference: payment.reference } } });
        return payment;
      }, { isolationLevel: "Serializable" });
      return { data };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "PAYMENT_EVIDENCE_CONFLICT", message: "The payment reference or remaining balance changed. Refresh the subscription and try again." });
      throw error;
    }
  }
  async review(actorId: string, id: string, status: "APPROVED" | "REJECTED" | "REVERSED", reviewNote: string) {
    const existing = await this.prisma.platformPaymentApproval.findUnique({ where: { id }, select: { status: true, createdById: true, subscriptionId: true } });
    if (!existing) throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
    if (existing.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "The person who submitted evidence cannot approve it." });
    if (status === "REVERSED") {
      if (existing.status !== "APPROVED") throw new ConflictException({ code: "APPROVED_PAYMENT_REQUIRED" });
      const result = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.platformPaymentApproval.updateMany({ where: { id, status: "APPROVED" }, data: { status: "REVERSED", reviewNote, reviewedById: actorId, reviewedAt: new Date() } });
        if (!changed.count) throw new ConflictException({ code: "APPROVED_PAYMENT_REQUIRED" });
        const [subscription, approved] = await Promise.all([
          tx.platformSubscription.findUniqueOrThrow({ where: { id: existing.subscriptionId }, select: { amount: true } }),
          tx.platformPaymentApproval.aggregate({ where: { subscriptionId: existing.subscriptionId, status: "APPROVED" }, _sum: { amount: true } }),
        ]);
        if (Number(approved._sum.amount ?? 0) < Number(subscription.amount)) await tx.platformSubscription.update({ where: { id: existing.subscriptionId }, data: { status: "PAST_DUE", version: { increment: 1 } } });
        await tx.platformAuditEvent.create({ data: { actorId, action: "PAYMENT_REVERSED", targetType: "PlatformPaymentApproval", targetId: id, metadata: { reviewNote } } });
        return tx.platformPaymentApproval.findUniqueOrThrow({ where: { id } });
      });
      return { data: result };
    }
    if (existing.status !== "PENDING") throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformPaymentApproval.updateMany({ where: { id, status: "PENDING" }, data: { status, reviewNote, reviewedById: actorId, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
      if (status === "APPROVED") {
        const [subscription, approved] = await Promise.all([
          tx.platformSubscription.findUniqueOrThrow({ where: { id: existing.subscriptionId }, select: { amount: true } }),
          tx.platformPaymentApproval.aggregate({ where: { subscriptionId: existing.subscriptionId, status: "APPROVED" }, _sum: { amount: true } }),
        ]);
        if (Number(approved._sum.amount ?? 0) >= Number(subscription.amount)) await tx.platformSubscription.update({ where: { id: existing.subscriptionId }, data: { status: "ACTIVE", version: { increment: 1 } } });
      }
      await tx.platformAuditEvent.create({ data: { actorId, action: `PAYMENT_${status}`, targetType: "PlatformPaymentApproval", targetId: id, metadata: { reviewNote } } });
      return tx.platformPaymentApproval.findUniqueOrThrow({ where: { id } });
    });
    return { data: result };
  }
}
