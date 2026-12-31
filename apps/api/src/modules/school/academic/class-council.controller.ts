import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { ClassCouncilService } from "./class-council.service.js";

const previewSchema = z.object({ sectionId: z.string().uuid(), classId: z.string().uuid(), academicYearId: z.string().uuid(), destinationAcademicYearId: z.string().uuid() });
const decisionSchema = z.object({ enrollmentId: z.string().uuid(), action: z.enum(["PROMOTE", "REPEAT", "TRANSFER", "GRADUATE"]), targetSectionId: z.string().uuid().optional(), targetClassId: z.string().uuid().optional(), targetAcademicYearId: z.string().uuid().optional(), note: z.string().trim().min(3).max(500) });
const commitSchema = previewSchema.extend({ sourceSnapshotVersion: z.number().int().positive(), decisions: z.array(decisionSchema).min(1).max(500) });
const managers = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-class-council")
@Controller("v1/academic/councils")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ClassCouncilController {
  constructor(@Inject(ClassCouncilService) private readonly councilService: ClassCouncilService) {}

  @Post("preview")
  @ApiOperation({ summary: "Preview promotion and year rollover choices from the latest approved class snapshot" })
  async preview(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = previewSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_COUNCIL_PREVIEW", issues: parsed.error.issues });
    return this.councilService.preview(actor.tenantId, parsed.data);
  }

  @Post()
  @ApiOperation({ summary: "Commit audited class-council decisions and create next-year enrollment history" })
  async commit(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = commitSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_COUNCIL_DECISIONS", issues: parsed.error.issues });
    if (new Set(parsed.data.decisions.map((decision) => decision.enrollmentId)).size !== parsed.data.decisions.length) throw new BadRequestException({ code: "DUPLICATE_COUNCIL_DECISION" });
    return this.councilService.commit(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Get()
  @ApiOperation({ summary: "List recent class-council sessions for the authenticated school" })
  async list(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.councilService.list(actor.tenantId);
  }
}
