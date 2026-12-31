import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { ReportsService } from "./reports.service.js";

const managers = ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"];
const templateInput = z.object({ sectionId: z.string().uuid(), name: z.string().trim().min(2).max(120), kind: z.enum(["REPORT_CARD", "TRANSCRIPT"]), language: z.enum(["en", "fr"]), title: z.string().trim().min(2).max(160), showComments: z.boolean().default(true), showMarks: z.boolean().default(true) });
const actionInput = z.object({ resultRunId: z.string().uuid(), templateId: z.string().uuid(), language: z.enum(["en", "fr"]).optional() });

@ApiTags("school-reports")
@Controller("v1/reports")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reportsService: ReportsService) {}

  @Get("templates")
  async templates(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.reportsService.listTemplates(actor.tenantId);
  }

  @Post("templates")
  async saveTemplate(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.slice(0, 2).includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = templateInput.safeParse(raw); if (!parsed.success) throw new BadRequestException({ code: "INVALID_REPORT_TEMPLATE", issues: parsed.error.issues });
    return this.reportsService.saveTemplate(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Post("preview")
  @ApiOperation({ summary: "Preview a report from the latest approved result snapshot" })
  async preview(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); const input = actionInput.safeParse(raw); if (!input.success) throw new BadRequestException({ code: "INVALID_REPORT_PREVIEW" });
    return this.reportsService.preview(actor.tenantId, input.data);
  }

  @Post("issue")
  @ApiOperation({ summary: "Generate, privately store and record report cards or transcripts" })
  async issue(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); const input = actionInput.safeParse(raw); if (!input.success) throw new BadRequestException({ code: "INVALID_REPORT_ISSUANCE" });
    return this.reportsService.issue(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", input.data);
  }

  @Get("issuances")
  async issuances(@Req() request: SchoolRequest) { const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); return this.reportsService.listIssuances(actor.tenantId); }

  @Post("issuances/:id/download")
  async download(@Req() request: SchoolRequest, @Param("id") id: string) { const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); return this.reportsService.download(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", id); }
}
