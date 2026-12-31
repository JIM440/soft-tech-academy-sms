import { Module } from "@nestjs/common";
import { CoreModule } from "./core/core.module.js";
import { PublicModule } from "./modules/public/public.module.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { AcademicModule } from "./modules/school/academic/academic.module.js";
import { ResultsModule } from "./modules/school/results/results.module.js";
import { WorkspaceModule } from "./modules/school/workspace/workspace.module.js";
import { PlatformModule } from "./modules/platform/platform.module.js";
import { MobileModule } from "./modules/school/mobile/mobile.module.js";
import { JwtModule } from "@nestjs/jwt";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";

if (!process.env.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET.length < 32) {
  throw new Error("JWT_ACCESS_SECRET must be configured with at least 32 characters");
}

@Module({
  imports: [
    CoreModule,
    AuthModule,
    AcademicModule,
    ResultsModule,
    WorkspaceModule,
    PlatformModule,
    MobileModule,
    PublicModule,
    JwtModule.register({ global: true, secret: process.env.JWT_ACCESS_SECRET, signOptions: { issuer: "academy-api" } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
