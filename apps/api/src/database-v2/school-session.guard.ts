import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { V2SchoolAuthService } from "./school-auth.service.js";

type V2SchoolRequest = {
  headers: Record<string, string | undefined>;
  principal?: { memberId: string; tenantId: string; sessionId: string; role: string; email: string };
};

@Injectable()
export class V2SchoolSessionGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly auth: V2SchoolAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<V2SchoolRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException({ code: "AUTH_REQUIRED" });
    try {
      const claims = await this.jwt.verifyAsync<{
        sub: string;
        sid: string;
        tenantId: string;
        memberId: string;
        role: string;
        aud: string;
        version: number;
      }>(header.slice(7), { audience: "school", issuer: "academy-api" });
      if (claims.aud !== "school" || !claims.sub || !claims.sid || !claims.tenantId || !claims.memberId || !Number.isInteger(claims.version)) {
        throw new Error("Invalid school session claims");
      }
      const principal = await this.auth.validateSession(claims);
      request.principal = { ...principal, email: claims.sub };
      return true;
    } catch {
      throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    }
  }
}
