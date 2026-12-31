import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformRefundsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list() {
    const data = await this.prisma.platformRefundApproval.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const payments = await this.prisma.platformPaymentApproval.findMany({ where: { id: { in: data.map((item) => item.paymentId) } }, select: { id: true, reference: true, tenantId: true } });
    const paymentById = new Map(payments.map((item) => [item.id, item]));
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: payments.map((item) => item.tenantId) } }, select: { id: true, name: true } });
    const tenantById = new Map(tenants.map((item) => [item.id, item.name]));
    return { data: data.map((item) => ({ ...item, paymentReference: paymentById.get(item.paymentId)?.reference ?? "Unknown", tenantName: tenantById.get(item.tenantId) ?? "Unknown institution" })) };
  }
  async request(actorId: string, input: { paymentId: string; amount: number; reason: string }) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PlatformPaymentApproval" WHERE "id" = ${input.paymentId}::uuid FOR UPDATE`;
      const payment = await tx.platformPaymentApproval.findUnique({ where: { id: input.paymentId }, select: { tenantId: true, amount: true, currency: true, status: true } });
      if (!payment || payment.status !== "APPROVED") throw new BadRequestException({ code: "PAYMENT_NOT_REFUNDABLE" });
      const prior = await tx.platformRefundApproval.aggregate({ where: { paymentId: input.paymentId, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
      if (Number(prior._sum.amount ?? 0) + input.amount > Number(payment.amount)) throw new BadRequestException({ code: "REFUND_OVER_PAYMENT" });
      const refund = await tx.platformRefundApproval.create({ data: { paymentId: input.paymentId, tenantId: payment.tenantId, amount: input.amount, currency: payment.currency, reason: input.reason, createdById: actorId } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "REFUND_REQUESTED", targetType: "PlatformRefundApproval", targetId: refund.id, metadata: { paymentId: refund.paymentId, amount: String(refund.amount), reason: refund.reason } } });
      return refund;
    });
    return { data: result };
  }
  async review(actorId: string, id: string, status: "APPROVED" | "REJECTED", reviewNote: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformRefundApproval.findUnique({ where: { id }, select: { status: true, createdById: true } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "REFUND_NOT_PENDING" });
      if (item.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES" });
      const update = await tx.platformRefundApproval.updateMany({ where: { id, status: "PENDING" }, data: { status, reviewNote, reviewedById: actorId, reviewedAt: new Date() } });
      if (!update.count) throw new ConflictException({ code: "REFUND_NOT_PENDING" });
      const reviewed = await tx.platformRefundApproval.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `REFUND_${status}`, targetType: "PlatformRefundApproval", targetId: id, metadata: { reviewNote, externalPayoutRequired: status === "APPROVED" } } });
      return reviewed;
    });
    return { data: { ...result, payoutInstruction: result.status === "APPROVED" ? "Approved for external refund processing; no funds were moved by this app." : null } };
  }
}
