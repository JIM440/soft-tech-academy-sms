import { Body, BadRequestException, Controller, ForbiddenException, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { ResultOptionsService } from "./result-options.service.js";
import { ResultReconciliationService } from "./result-reconciliation.service.js";
import { ResultPublicationService } from "./result-publication.service.js";
import { ResultRunService } from "./result-run.service.js";
import { ResultSubmissionService } from "./result-submission.service.js";
import { ResultReviewService } from "./result-review.service.js";
import { ResultApprovalService } from "./result-approval.service.js";

const reasonSchema = z.object({ reason: z.string().trim().min(5).max(500).optional() });
const createRunSchema = z.object({ classId: z.string().uuid(), periodId: z.string().uuid() });
const finalRoles = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-results")
@Controller("v1/results")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ResultWorkflowController {
  constructor(@Inject(ResultOptionsService) private readonly resultOptions: ResultOptionsService, @Inject(ResultReconciliationService) private readonly reconciliationService: ResultReconciliationService, @Inject(ResultPublicationService) private readonly publicationService: ResultPublicationService, @Inject(ResultRunService) private readonly resultRunService: ResultRunService, @Inject(ResultSubmissionService) private readonly submissionService: ResultSubmissionService, @Inject(ResultReviewService) private readonly reviewService: ResultReviewService, @Inject(ResultApprovalService) private readonly approvalService: ResultApprovalService) {}

  @Post("runs")
  @ApiOperation({ summary: "Create or retrieve a draft result run for a configured class and period" })
  async createRun(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = createRunSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_RESULT_CONTEXT", issues: parsed.error.issues });
    return this.resultRunService.create(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data.classId, parsed.data.periodId);
  }
  @Get("options")
  @ApiOperation({ summary: "List authorized class and period choices for result work" })
  async options(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.resultOptions.list(actor);
  }

  @Post(":runId/submit")
  @ApiOperation({ summary: "Submit complete class-period marks for academic review" })
  async submit(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles, "TEACHER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.submissionService.submit(actor.tenantId, actor.memberId, actor.role, request.headers["x-request-id"] ?? "not-provided", runId);
  }
  @Post(":runId/review")
  @ApiOperation({ summary: "Record an examination officer review recommendation" })
  async review(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.reviewService.review(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", runId);
  }

  @Post(":runId/return")
  @ApiOperation({ summary: "Return a submitted result for correction with a required reason" })
  async returnForCorrection(@Req() request: SchoolRequest, @Param("runId") runId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reasonSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.reason) throw new BadRequestException({ code: "RETURN_REASON_REQUIRED", message: "Provide a correction reason of at least five characters." });
    return this.reviewService.returnForCorrection(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", runId, parsed.data.reason);
  }
  @Post(":runId/approve")
  @ApiOperation({ summary: "Approve a submitted result and freeze an immutable result snapshot" })
  async approve(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Only a school administrator or principal can approve results." });
    return this.approvalService.approve(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", runId);
  }

  @Get(":runId/reconciliation")
  @ApiOperation({ summary: "Compare the latest approved snapshot with the previous snapshot for a result run" })
  async reconciliation(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.reconciliationService.get(actor.tenantId, runId);
  }
  @Post(":runId/publish")
  @ApiOperation({ summary: "Publish an approved result snapshot to authorized parent and learner views" })
  async publish(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (!finalRoles.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.publicationService.publish(actor.tenantId, actor.memberId, runId);
  }

  @Post(":runId/reopen")
  @ApiOperation({ summary: "Reopen a locked result run with an audited reason" })
  async reopen(@Req() request: SchoolRequest, @Param("runId") runId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!finalRoles.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reasonSchema.safeParse(raw);
    const reason = parsed.success ? parsed.data.reason ?? "" : "";
    if (!reason) throw new BadRequestException({ code: "REOPEN_REASON_REQUIRED", message: "Provide a reason of at least five characters." });
    return this.publicationService.reopen(actor.tenantId, actor.memberId, runId, reason);
  }
}
