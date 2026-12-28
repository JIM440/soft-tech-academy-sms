import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PlatformAuthService } from "./platform-auth.service.js";

export type PlatformPrincipal = { id: string; fullName: string; email: string; role: string; sessionId: string };
export type PlatformRequest = { headers: Record<string, string | undefined>; principal?: PlatformPrincipal };

@Injectable()
export class PlatformJwtGuard implements CanActivate {
  constructor(@Inject(JwtService) private readonly jwt: JwtService, @Inject(PlatformAuthService) private readonly auth: PlatformAuthService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<PlatformRequest>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException({ code: "AUTH_REQUIRED" });
    try {
      const claims = await this.jwt.verifyAsync<{ sub: string; sid: string; identityId: string; aud: string }>(header.slice(7), { audience: "platform", issuer: "academy-api" });
      if (claims.aud !== "platform") throw new Error("Wrong token audience");
      const identity = await this.auth.authenticate(claims.identityId, claims.sid);
      request.principal = { ...identity, sessionId: claims.sid };
      return true;
    } catch {
      throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    }
  }
}
