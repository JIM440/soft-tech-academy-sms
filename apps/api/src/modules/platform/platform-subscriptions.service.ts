import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

type CreateSubscriptionInput = { tenantId: string; priceVersionId: string; planName: string; amount: number; startsAt: string; endsAt: string; status: "TRIAL" | "PAST_DUE" | "SUSPENDED" | "CANCELLED" | "EXPIRED" };
type SubscriptionStatus = CreateSubscriptionInput["status"] | "ACTIVE";

@Injectable()
export class PlatformSubscriptionsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    const data = await this.prisma.platformSubscription.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true } });
    const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  async create(actorId: string, input: CreateSubscriptionInput) {
    if (!await this.prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const price = await this.prisma.platformPriceVersion.findUnique({ where: { id: input.priceVersionId }, select: { planName: true, amount: true, status: true } });
    if (!price || price.status !== "APPROVED" || price.planName !== input.planName || Number(price.amount) !== input.amount) throw new BadRequestException({ code: "PRICE_VERSION_INVALID", message: "Choose an approved price version matching the plan and amount." });
    const startsAt = new Date(input.startsAt); const endsAt = new Date(input.endsAt);
    const data = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${input.tenantId}::uuid FOR UPDATE`;
      const overlapping = await tx.platformSubscription.findFirst({ where: { tenantId: input.tenantId, status: { in: ["TRIAL", "ACTIVE"] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, select: { id: true } });
      if (overlapping) throw new ConflictException({ code: "SUBSCRIPTION_COVERAGE_OVERLAP", message: "This institution already has trial or paid coverage during those dates." });
      return tx.platformSubscription.create({ data: { tenantId: input.tenantId, priceVersionId: input.priceVersionId, planName: input.planName, amount: input.amount, startsAt, endsAt, status: input.status, createdById: actorId } });
    }, { isolationLevel: "Serializable" });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SUBSCRIPTION_CREATED", targetType: "PlatformSubscription", targetId: data.id, metadata: { tenantId: data.tenantId, status: data.status, amount: String(data.amount) } } });
    return { data };
  }

  async update(actorId: string, id: string, status: SubscriptionStatus, expectedVersion: number) {
    const current = await this.prisma.platformSubscription.findUnique({ where: { id }, select: { tenantId: true, startsAt: true, endsAt: true } });
    if (!current) throw new ConflictException({ code: "SUBSCRIPTION_VERSION_CONFLICT" });
    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${current.tenantId}::uuid FOR UPDATE`;
      if (status === "TRIAL") { const overlapping = await tx.platformSubscription.findFirst({ where: { tenantId: current.tenantId, id: { not: id }, status: { in: ["TRIAL", "ACTIVE"] }, startsAt: { lt: current.endsAt }, endsAt: { gt: current.startsAt } }, select: { id: true } }); if (overlapping) throw new ConflictException({ code: "SUBSCRIPTION_COVERAGE_OVERLAP" }); }
      return tx.platformSubscription.updateMany({ where: { id, version: expectedVersion }, data: { status, version: { increment: 1 } } });
    }, { isolationLevel: "Serializable" });
    if (!changed.count) throw new ConflictException({ code: "SUBSCRIPTION_VERSION_CONFLICT" });
    const result = await this.prisma.platformSubscription.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SUBSCRIPTION_STATUS_CHANGED", targetType: "PlatformSubscription", targetId: id, metadata: { status: result.status, version: result.version } } });
    return { data: result };
  }
}
