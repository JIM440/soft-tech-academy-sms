import { BadRequestException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

type CreateQuoteInput = {
  offerRequestId?: string | undefined;
  tenantId?: string | undefined;
  institutionName: string;
  contactName: string;
  email: string;
  studentCountBand: string;
  amount: number;
  validUntil: string;
  notes?: string | undefined;
};

@Injectable()
export class PlatformQuotesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    return { data: await this.prisma.platformQuote.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) };
  }

  async create(actorId: string, input: CreateQuoteInput) {
    if (input.offerRequestId && !await this.prisma.introductoryOfferRequest.findUnique({ where: { id: input.offerRequestId }, select: { id: true } })) throw new BadRequestException({ code: "OFFER_REQUEST_NOT_FOUND" });
    if (input.tenantId && !await this.prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const quote = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformQuote.create({ data: { institutionName: input.institutionName, contactName: input.contactName, email: input.email, studentCountBand: input.studentCountBand, amount: input.amount, validUntil: new Date(input.validUntil), createdById: actorId, status: "DRAFT", ...(input.offerRequestId ? { offerRequestId: input.offerRequestId } : {}), ...(input.tenantId ? { tenantId: input.tenantId } : {}), ...(input.notes ? { notes: input.notes } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "COMMERCIAL_QUOTE_CREATED", targetType: "PlatformQuote", targetId: item.id, metadata: { institutionName: item.institutionName, amount: String(item.amount), currency: item.currency } } });
      return item;
    });
    return { data: quote };
  }

  async update(actorId: string, actorRole: string, id: string, status: "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED" | "EXPIRED") {
    const existing = await this.prisma.platformQuote.findUnique({ where: { id }, select: { createdById: true, status: true } });
    if (!existing) throw new BadRequestException({ code: "QUOTE_NOT_FOUND" });
    if (["SENT", "ACCEPTED"].includes(status)) {
      if (actorRole === "COMMERCIAL_SUPPORT" || existing.createdById === actorId) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different super administrator or finance approver must approve quote handoff." });
    }
    if (actorRole === "FINANCE_APPROVER" && !["SENT", "ACCEPTED", "DECLINED"].includes(status)) throw new ForbiddenException({ code: "PLATFORM_ROLE_REQUIRED" });
    const result = await this.prisma.platformQuote.update({ where: { id }, data: { status, ...(["SENT", "ACCEPTED"].includes(status) ? { reviewedById: actorId, reviewedAt: new Date() } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "COMMERCIAL_QUOTE_STATUS_CHANGED", targetType: "PlatformQuote", targetId: id, metadata: { status: result.status } } });
    return { data: result };
  }
}
