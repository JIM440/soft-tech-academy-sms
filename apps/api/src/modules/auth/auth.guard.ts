import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../prisma.service.js";

export type SchoolPrincipal = { memberId: string; tenantId: string; sessionId: string; role: string; email: string };
export type SchoolRequest = { headers: Record<string, string | undefined>; url?: string; principal?: SchoolPrincipal };

@Injectable()
export class SchoolJwtGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwt: JwtService, @Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SchoolRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException({ code: "AUTH_REQUIRED" });
    let coverageRequired = false;
    try {
      const claims = await this.jwt.verifyAsync<{ sub: string; sid: string; tenantId: string; memberId: string; role: string; aud: string; version: number }>(header.slice(7), { audience: "school", issuer: "academy-api" });
      if (claims.aud !== "school") throw new Error("Wrong token audience");
      const session = await this.prisma.withTenant(claims.tenantId, (tx) => tx.authSession.findFirst({
        where: { id: claims.sid, tenantId: claims.tenantId, memberId: claims.memberId, revokedAt: null, expiresAt: { gt: new Date() }, member: { status: "ACTIVE" }, tenant: { status: "ACTIVE" } },
        select: { id: true, member: { select: { version: true, role: true } } },
      }));
      if (!session || session.member.version !== claims.version) throw new Error("Session inactive or role was changed");
      const now = new Date();
      const coverage = await this.prisma.platformSubscription.findFirst({ where: { tenantId: claims.tenantId, status: { in: ["TRIAL", "ACTIVE"] }, startsAt: { lte: now }, endsAt: { gt: now } }, select: { id: true } });
      coverageRequired = !coverage;
      request.principal = { memberId: claims.memberId, tenantId: claims.tenantId, sessionId: claims.sid, role: session.member.role, email: claims.sub };
    } catch {
      throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    }
    const coverageException = request.url?.endsWith("/v1/auth/school/me") || request.url?.endsWith("/v1/auth/school/logout") || request.url?.includes("/v1/school-workspace/agreements");
    if (coverageRequired && !coverageException) throw new ForbiddenException({ code: "SUBSCRIPTION_COVERAGE_REQUIRED", message: "This institution does not have active subscription coverage. Contact SoftTech support." });
    return true;
  }
}
