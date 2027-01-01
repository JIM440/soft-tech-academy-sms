import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { V2PrismaService } from "./v2-prisma.service.js";

const ACCESS_SECONDS = 10 * 60;
const SESSION_DAYS = 20;

@Injectable()
export class V2SchoolAuthService {
  private readonly dummyHash = argon2.hash(randomBytes(32));

  constructor(private readonly prisma: V2PrismaService, private readonly jwt: JwtService) {}

  private async issueTokens(
    session: { id: string; schoolId: string; schoolUserId: string },
    user: { fullName: string; email: string; role: string; version: number },
    schoolSlug: string,
    expectedRefreshTokenHash?: string,
  ) {
    const refreshToken = randomBytes(32).toString("base64url");
    const refreshTokenHash = await argon2.hash(refreshToken);
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
    const changed = await this.prisma.withSchool(session.schoolId, (tx) => tx.schoolSession.updateMany({
      where: {
        id: session.id,
        schoolId: session.schoolId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        ...(expectedRefreshTokenHash ? { refreshTokenHash: expectedRefreshTokenHash } : {}),
      },
      data: { refreshTokenHash, expiresAt, lastUsedAt: new Date() },
    }));
    if (changed.count !== 1) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });

    const accessToken = await this.jwt.signAsync({
      sub: user.email,
      sid: session.id,
      tenantId: session.schoolId,
      memberId: session.schoolUserId,
      role: user.role,
      version: user.version,
      aud: "school",
    }, { expiresIn: ACCESS_SECONDS });
    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: ACCESS_SECONDS,
      sessionId: session.id,
      tenantId: session.schoolId,
      tenantSlug: schoolSlug,
      member: { fullName: user.fullName, email: user.email, role: user.role },
    };
  }

  async signIn(input: { tenantSlug: string; email: string; password: string }) {
    const normalizedEmail = input.email.trim().toLocaleLowerCase("en-US");
    const school = await this.prisma.school.findUnique({ where: { slug: input.tenantSlug }, select: { id: true, status: true } });
    const user = school?.status === "ACTIVE"
      ? await this.prisma.withSchool(school.id, (tx) => tx.schoolUser.findUnique({ where: { schoolId_normalizedEmail: { schoolId: school.id, normalizedEmail } } }))
      : null;
    const hash = user?.passwordHash ?? await this.dummyHash;
    const valid = await argon2.verify(hash, input.password).catch(() => false);
    if (!valid || !school || school.status !== "ACTIVE" || !user || user.status !== "ACTIVE") {
      const platformAdmin = await this.prisma.platformAdmin.findUnique({ where: { email: normalizedEmail }, select: { passwordHash: true, active: true } });
      const platformHash = platformAdmin?.passwordHash ?? await this.dummyHash;
      const isPlatformAccount = await argon2.verify(platformHash, input.password).catch(() => false);
      if (platformAdmin?.active && isPlatformAccount) {
        throw new ForbiddenException({ code: "WEB_ONLY_ACCOUNT", message: "This account uses the SoftTech web workspace." });
      }
      throw new UnauthorizedException({ code: "INVALID_CREDENTIALS", message: "The institution or sign-in details could not be verified." });
    }

    const initialHash = await argon2.hash(randomBytes(32));
    const session = await this.prisma.withSchool(school.id, (tx) => tx.schoolSession.create({
      data: {
        schoolId: school.id,
        schoolUserId: user.id,
        refreshTokenHash: initialHash,
        expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
      },
      select: { id: true, schoolId: true, schoolUserId: true },
    }));
    return this.issueTokens(session, user, input.tenantSlug);
  }

  async refresh(schoolSlug: string, sessionId: string, refreshToken: string) {
    const school = await this.prisma.school.findUnique({ where: { slug: schoolSlug }, select: { id: true, status: true } });
    const session = school?.status === "ACTIVE"
      ? await this.prisma.withSchool(school.id, (tx) => tx.schoolSession.findFirst({
        where: { id: sessionId, schoolId: school.id, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: "ACTIVE" } },
        select: {
          id: true,
          schoolId: true,
          schoolUserId: true,
          refreshTokenHash: true,
          user: { select: { fullName: true, email: true, role: true, version: true } },
        },
      }))
      : null;
    if (!session) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });

    const valid = await argon2.verify(session.refreshTokenHash, refreshToken).catch(() => false);
    if (!valid) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    return this.issueTokens(session, session.user, schoolSlug, session.refreshTokenHash);
  }

  async me(schoolId: string, schoolUserId: string) {
    const user = await this.prisma.withSchool(schoolId, (tx) => tx.schoolUser.findFirst({
      where: { id: schoolUserId, schoolId, status: "ACTIVE" },
      select: { id: true, fullName: true, email: true, role: true, mustResetPassword: true, schoolId: true },
    }));
    if (!user) throw new UnauthorizedException({ code: "INVALID_SESSION" });
    const { schoolId: tenantId, ...member } = user;
    return { data: { ...member, tenantId } };
  }

  async validateSession(claims: { sid: string; tenantId: string; memberId: string; version: number }) {
    const session = await this.prisma.withSchool(claims.tenantId, (tx) => tx.schoolSession.findFirst({
      where: {
        id: claims.sid,
        schoolId: claims.tenantId,
        schoolUserId: claims.memberId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: "ACTIVE", school: { status: "ACTIVE" } },
      },
      select: { id: true, user: { select: { id: true, email: true, role: true, version: true } } },
    }));
    if (!session || session.user.version !== claims.version) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    return {
      memberId: session.user.id,
      tenantId: claims.tenantId,
      sessionId: session.id,
      role: session.user.role,
      email: session.user.email,
    };
  }

  async revoke(sessionId: string, schoolId: string) {
    await this.prisma.withSchool(schoolId, (tx) => tx.schoolSession.updateMany({
      where: { id: sessionId, schoolId, revokedAt: null },
      data: { revokedAt: new Date() },
    }));
    return { signedOut: true };
  }
}
