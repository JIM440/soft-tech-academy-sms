import { ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformPricingService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    return { data: await this.prisma.platformPriceVersion.findMany({ orderBy: [{ planName: "asc" }, { version: "desc" }], take: 200 }) };
  }

  async propose(actorId: string, input: { planName: string; amount: number; effectiveAt: string; notes?: string | undefined }) {
    const last = await this.prisma.platformPriceVersion.findFirst({ where: { planName: input.planName }, orderBy: { version: "desc" }, select: { version: true } });
    const price = await this.prisma.platformPriceVersion.create({ data: { planName: input.planName, amount: input.amount, effectiveAt: new Date(input.effectiveAt), version: (last?.version ?? 0) + 1, createdById: actorId, ...(input.notes ? { notes: input.notes } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "PRICE_VERSION_PROPOSED", targetType: "PlatformPriceVersion", targetId: price.id, metadata: { planName: price.planName, version: price.version, amount: String(price.amount) } } });
    return { data: price };
  }

  async review(actorId: string, id: string, status: "APPROVED" | "REJECTED") {
    const price = await this.prisma.platformPriceVersion.findUnique({ where: { id }, select: { status: true, createdById: true, planName: true } });
    if (!price || price.status !== "DRAFT") throw new ConflictException({ code: "PRICE_NOT_PENDING" });
    if (price.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different operator must approve a price version." });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformPriceVersion.updateMany({ where: { id, status: "DRAFT" }, data: { status, reviewedById: actorId, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "PRICE_NOT_PENDING" });
      const reviewed = await tx.platformPriceVersion.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: `PRICE_VERSION_${status}`, targetType: "PlatformPriceVersion", targetId: id, metadata: { planName: price.planName, status: reviewed.status } } });
      return reviewed;
    });
    return { data: result };
  }
}
