import { BadRequestException, Body, Controller, Get, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { PlatformAuthService } from "./platform-auth.service.js";
import { PlatformJwtGuard, type PlatformRequest } from "./platform-auth.guard.js";

const signInSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200), code: z.string().regex(/^(?:\d{6}|\d{6}-?\d{6})$/).optional() });
const setupSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200), secret: z.string().regex(/^[A-Z2-7]{32}$/i).optional(), code: z.string().regex(/^\d{6}$/).optional() });
const acceptInviteSchema = z.object({ token: z.string().min(32).max(128), password: z.string().min(16).max(200) });

@ApiTags("platform-auth")
@Controller("v1/auth/platform")
export class PlatformAuthController {
  constructor(@Inject(PlatformAuthService) private readonly auth: PlatformAuthService) {}

  @Post("sign-in")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async signIn(@Body() body: unknown) {
    const parsed = signInSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.auth.signIn(parsed.data);
  }

  @Post("mfa/setup")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async setupMfa(@Body() body: unknown) {
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.auth.setupMfa(parsed.data);
  }

  @Post("invite/accept")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async acceptInvite(@Body() body: unknown) {
    const parsed = acceptInviteSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.auth.acceptInvite(parsed.data);
  }

  @Get("me")
  @UseGuards(PlatformJwtGuard)
  @ApiBearerAuth()
  me(@Req() request: PlatformRequest) { return { data: request.principal }; }

  @Post("logout")
  @UseGuards(PlatformJwtGuard)
  @ApiBearerAuth()
  logout(@Req() request: PlatformRequest) {
    const principal = request.principal!;
    return this.auth.revoke(principal.id, principal.sessionId);
  }
}
