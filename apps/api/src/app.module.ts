import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service.js";
import { PublicController } from "./public.controller.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { SchoolJwtGuard } from "./auth.guard.js";
import { JwtModule } from "@nestjs/jwt";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { CloudinaryMediaService } from "./cloudinary-media.service.js";
import { MobileController } from "./mobile.controller.js";
import { PlatformAuthController } from "./platform-auth.controller.js";
import { PlatformController } from "./platform.controller.js";
import { PlatformAuthService } from "./platform-auth.service.js";
import { PlatformJwtGuard } from "./platform-auth.guard.js";

if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error("JWT_ACCESS_SECRET must be configured with at least 32 characters");
}

@Module({
  imports: [
    JwtModule.register({ global: true, secret: process.env.JWT_ACCESS_SECRET, signOptions: { issuer: "academy-api" } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
  ],
  controllers: [PublicController, AuthController, MobileController, PlatformAuthController, PlatformController],
  providers: [PrismaService, AuthService, SchoolJwtGuard, PlatformAuthService, PlatformJwtGuard, CloudinaryMediaService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
