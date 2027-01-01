import { Module } from "@nestjs/common";
import { V2PrismaService } from "./v2-prisma.service.js";
import { EnrollmentPlacementService } from "./enrollment-placement.service.js";
import { AcademicCatalogService } from "./academic-catalog.service.js";
import { V2SchoolAuthService } from "./school-auth.service.js";
import { V2SchoolSessionGuard } from "./school-session.guard.js";
import { V2PasswordResetService } from "./password-reset.service.js";
import { V2SchoolUsersService } from "./school-users.service.js";

@Module({
  providers: [V2PrismaService, EnrollmentPlacementService, AcademicCatalogService, V2SchoolAuthService, V2SchoolSessionGuard, V2PasswordResetService, V2SchoolUsersService],
  exports: [V2PrismaService, EnrollmentPlacementService, AcademicCatalogService, V2SchoolAuthService, V2SchoolSessionGuard, V2PasswordResetService, V2SchoolUsersService],
})
export class DatabaseV2Module {}
