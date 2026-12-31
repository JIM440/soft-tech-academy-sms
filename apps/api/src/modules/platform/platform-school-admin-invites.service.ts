import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformSchoolAdminInvitesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async create(actorId: string, tenantId: string, fullName: string, emailInput: string) {
    const email = emailInput.toLowerCase();
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, slug: true, name: true, status: true } });
    if (!tenant || tenant.status === "ARCHIVED") throw new BadRequestException({ code: "INSTITUTION_NOT_AVAILABLE" });
    const existingMember = await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail: email } }, select: { id: true } }));
    if (existingMember) throw new ConflictException({ code: "SCHOOL_ACCOUNT_EXISTS", message: "This email already has an account at the institution." });
    await this.prisma.platformSchoolAdminInvite.updateMany({ where: { tenantId: tenant.id, email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    const token = randomBytes(32).toString("base64url");
    const invite = await this.prisma.platformSchoolAdminInvite.create({ data: { tenantId: tenant.id, email, fullName, tokenHash: createHash("sha256").update(token).digest("hex"), invitedById: actorId, expiresAt: new Date(Date.now() + 7 * 86400_000) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "SCHOOL_ADMIN_INVITED", targetType: "Tenant", targetId: tenant.id, metadata: { inviteId: invite.id, email, expiresAt: invite.expiresAt } } });
    return { data: { id: invite.id, tenantSlug: tenant.slug, institutionName: tenant.name, email, expiresAt: invite.expiresAt }, token };
  }
}
