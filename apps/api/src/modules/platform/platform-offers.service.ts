import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import type { Prisma } from "../../generated/prisma/client.js";

@Injectable()
export class PlatformOffersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(page: number, pageSize: number, where: Prisma.IntroductoryOfferRequestWhereInput) {
    const [items, total] = await Promise.all([
      this.prisma.introductoryOfferRequest.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.introductoryOfferRequest.count({ where }),
    ]);
    return { data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
  async update(actorId: string, id: string, changes: { status?: "NEW" | "CONTACTED" | "QUALIFIED" | "DECLINED" | "CONVERTED" | undefined; assignedToEmail?: string | null | undefined; internalNotes?: string | null | undefined }) {
    if (changes.assignedToEmail) {
      const owner = await this.prisma.platformIdentity.findUnique({ where: { email: changes.assignedToEmail }, select: { active: true, role: true } });
      if (!owner?.active || !["SUPER_ADMIN", "COMMERCIAL_SUPPORT"].includes(owner.role)) throw new BadRequestException({ code: "INVALID_COMMERCIAL_OWNER", message: "Assign this enquiry to an active commercial or super administrator." });
    }
    const offer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.introductoryOfferRequest.update({ where: { id }, data: { ...(changes.status ? { status: changes.status } : {}), ...(changes.assignedToEmail !== undefined ? { assignedToEmail: changes.assignedToEmail } : {}), ...(changes.internalNotes !== undefined ? { internalNotes: changes.internalNotes } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "OFFER_QUALIFICATION_UPDATED", targetType: "IntroductoryOfferRequest", targetId: id, metadata: { status: updated.status, assignedToEmail: updated.assignedToEmail, notesUpdated: changes.internalNotes !== undefined, institutionName: updated.institutionName } } });
      return updated;
    });
    return { data: offer };
  }
}
