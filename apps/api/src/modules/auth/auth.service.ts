import { ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../../prisma.service.js";

const ACCESS_SECONDS = 10 * 60;
const SESSION_DAYS = 20;

@Injectable()
export class AuthService {
  private dummyHash: Promise<string>;
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(JwtService) private readonly jwt: JwtService) {
    this.dummyHash = argon2.hash(randomBytes(32));
  }

  private async tokens(session: { id: string; tenantId: string; memberId: string }, member: { fullName: string; email: string; role: string; version: number }, tenantSlug: string, expectedRefreshTokenHash?: string) {
    const refreshToken = randomBytes(32).toString("base64url");
    const refreshTokenHash = await argon2.hash(refreshToken);
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
    const changed = await this.prisma.withTenant(session.tenantId, (tx) => tx.authSession.updateMany({ where: { id: session.id, tenantId: session.tenantId, revokedAt: null, expiresAt: { gt: new Date() }, ...(expectedRefreshTokenHash ? { refreshTokenHash: expectedRefreshTokenHash } : {}) }, data: { refreshTokenHash, expiresAt, lastUsedAt: new Date() } }));
    if (changed.count !== 1) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    const accessToken = await this.jwt.signAsync({
      sub: member.email,
      sid: session.id,
      tenantId: session.tenantId,
      memberId: session.memberId,
      role: member.role,
      version: member.version,
      aud: "school",
    }, { expiresIn: ACCESS_SECONDS });
    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: ACCESS_SECONDS,
      sessionId: session.id,
      tenantId: session.tenantId,
      tenantSlug,
      member: { fullName: member.fullName, email: member.email, role: member.role },
    };
  }

  async signIn(input: { tenantSlug: string; email: string; password: string }) {
    const normalizedEmail = input.email.trim().toLocaleLowerCase("en-US");
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: input.tenantSlug }, select: { id: true, status: true } });
    const member = tenant ? await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail } } })) : null;
    const hash = member?.passwordHash ?? await this.dummyHash;
    const valid = await argon2.verify(hash, input.password).catch(() => false);
    if (!valid || !tenant || tenant.status !== "ACTIVE" || !member || member.status !== "ACTIVE") {
      // Platform accounts authenticate on the separate admin domain, never in a school tenant.
      const platformIdentity = await this.prisma.platformIdentity.findUnique({ where: { email: normalizedEmail }, select: { passwordHash: true, active: true } });
      const platformHash = platformIdentity?.passwordHash ?? await this.dummyHash;
      const isPlatformAccount = await argon2.verify(platformHash, input.password).catch(() => false);
      if (platformIdentity?.active && isPlatformAccount) {
        throw new ForbiddenException({ code: "WEB_ONLY_ACCOUNT", message: "This account uses the SoftTech web workspace." });
      }
      throw new UnauthorizedException({ code: "INVALID_CREDENTIALS", message: "The institution or sign-in details could not be verified." });
    }
    const initialHash = await argon2.hash(randomBytes(32));
    const session = await this.prisma.withTenant(tenant.id, (tx) => tx.authSession.create({ data: {
      tenantId: tenant.id,
      memberId: member.id,
      refreshTokenHash: initialHash,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
    } }));
    return this.tokens(session, member, input.tenantSlug);
  }

  async refresh(tenantSlug: string, sessionId: string, refreshToken: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true, status: true } });
    const session = tenant ? await this.prisma.withTenant(tenant.id, (tx) => tx.authSession.findUnique({ where: { id: sessionId }, include: { member: true, tenant: true } })) : null;
    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.tenant.status !== "ACTIVE" || session.member.status !== "ACTIVE") {
      throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    }
    const valid = await argon2.verify(session.refreshTokenHash, refreshToken).catch(() => false);
    if (!valid) {
      throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    }
    return this.tokens(session, session.member, tenantSlug, session.refreshTokenHash);
  }

  async revoke(sessionId: string, tenantId: string) {
    await this.prisma.withTenant(tenantId, (tx) => tx.authSession.updateMany({ where: { id: sessionId, tenantId, revokedAt: null }, data: { revokedAt: new Date() } }));
    return { signedOut: true };
  }
}
