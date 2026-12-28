import { Body, Controller, Get, Post, Req, UseGuards, BadRequestException, Inject } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { refreshSessionSchema, schoolSignInSchema } from "@academy/contracts";
import { AuthService } from "./auth.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";
import { PrismaService } from "./prisma.service.js";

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
