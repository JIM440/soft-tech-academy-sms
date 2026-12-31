import { Global, Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { SchoolJwtGuard } from "./auth.guard.js";
import { PlatformAuthController } from "./platform-auth.controller.js";
import { PlatformAuthService } from "./platform-auth.service.js";
import { PlatformJwtGuard } from "./platform-auth.guard.js";
import { TeacherPasswordResetController } from "./teacher-password-reset.controller.js";

@Global()
@Module({
  controllers: [AuthController, PlatformAuthController, TeacherPasswordResetController],
  providers: [AuthService, SchoolJwtGuard, PlatformAuthService, PlatformJwtGuard],
  exports: [AuthService, SchoolJwtGuard, PlatformAuthService, PlatformJwtGuard],
})
export class AuthModule {}
