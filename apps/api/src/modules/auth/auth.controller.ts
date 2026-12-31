import { Body, Controller, Get, Post, Req, UseGuards, BadRequestException, Inject, UnauthorizedException, ConflictException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { createHash } from "node:crypto";
import * as argon2 from "argon2";
import { refreshSessionSchema, schoolSignInSchema } from "@academy/contracts";
import { AuthService } from "./auth.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";
import { PrismaService } from "../../prisma.service.js";

@ApiTags("school-auth")
@Controller("v1/auth/school")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService, @Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post("sign-in")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Sign in to one institution" })
  signIn(@Body() body: unknown) {
    const parsed = schoolSignInSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.auth.signIn(parsed.data);
  }

  @Post("invite/accept")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async acceptSchoolAdminInvite(@Body() body: unknown) {
    const parsed = z.object({ tenantSlug: z.string().trim().min(2).max(80), token: z.string().min(32).max(128), password: z.string().min(16).max(200) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST" });
    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const invite = await this.prisma.platformSchoolAdminInvite.findUnique({ where: { tokenHash } });
    const tenant = invite ? await this.prisma.tenant.findUnique({ where: { id: invite.tenantId }, select: { id: true, slug: true } }) : null;
    if (!invite || !tenant || tenant.slug !== parsed.data.tenantSlug || invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date()) throw new UnauthorizedException({ code: "INVITE_INVALID", message: "This invitation is invalid, expired, or already used." });
    const passwordHash = await argon2.hash(parsed.data.password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    try {
      const member = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.platformSchoolAdminInvite.updateMany({ where: { id: invite.id, tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, data: { acceptedAt: new Date() } });
        if (!claimed.count) throw new UnauthorizedException({ code: "INVITE_INVALID", message: "This invitation is invalid, expired, or already used." });
        await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenant.id}, true)`;
        const created = await tx.tenantMember.create({ data: { tenantId: tenant.id, fullName: invite.fullName, email: invite.email, normalizedEmail: invite.email.toLowerCase(), passwordHash, role: "SCHOOL_ADMIN", mustResetPassword: false } });
        await tx.platformAuditEvent.create({ data: { actorId: invite.invitedById, action: "SCHOOL_ADMIN_INVITE_ACCEPTED", targetType: "TenantMember", targetId: created.id, metadata: { tenantId: tenant.id, inviteId: invite.id, email: invite.email } } });
        return { fullName: created.fullName, email: created.email, tenantSlug: tenant.slug };
      }, { isolationLevel: "Serializable" });
      return { data: member };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SCHOOL_ACCOUNT_EXISTS", message: "This email already has an account at the institution." });
      throw error;
    }
  }

  @Post("refresh")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  refresh(@Body() body: unknown) {
    const parsed = refreshSessionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.auth.refresh(parsed.data.tenantSlug, parsed.data.sessionId, parsed.data.refreshToken);
  }

  @Get("me")
  @UseGuards(SchoolJwtGuard)
  @ApiBearerAuth()
  async me(@Req() request: SchoolRequest) {
    const principal = request.principal!;
    const member = await this.prisma.withTenant(principal.tenantId, (tx) => tx.tenantMember.findUnique({ where: { tenantId_id: { tenantId: principal.tenantId, id: principal.memberId } }, select: { id: true, fullName: true, email: true, role: true, mustResetPassword: true, tenantId: true } }));
    if (!member || member.tenantId !== principal.tenantId) throw new BadRequestException({ code: "INVALID_SESSION" });
    return { data: member };
  }

  @Post("logout")
  @UseGuards(SchoolJwtGuard)
  @ApiBearerAuth()
  logout(@Req() request: SchoolRequest) {
    const principal = request.principal!;
    return this.auth.revoke(principal.sessionId, principal.tenantId);
  }
}
