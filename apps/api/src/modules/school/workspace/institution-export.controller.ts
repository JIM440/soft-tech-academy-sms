import { Controller, ForbiddenException, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { InstitutionExportService } from "./institution-export.service.js";

const managers = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("institution-export")
@ApiBearerAuth()
@Controller("v1/institution-exports")
@UseGuards(SchoolJwtGuard)
export class InstitutionExportController {
  constructor(@Inject(InstitutionExportService) private readonly exports: InstitutionExportService) {}

  @Post()
  @ApiOperation({ summary: "Create a complete tenant scoped institution archive and record issuance" })
  create(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.exports.create(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided");
  }

  @Get()
  history(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.exports.history(actor.tenantId);
  }

  @Post(":id/download")
  download(@Req() request: SchoolRequest, @Param("id") id: string) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.exports.download(actor.tenantId, actor.memberId, id, request.headers["x-request-id"] ?? "not-provided");
  }
}
