import { BadRequestException, Controller, ForbiddenException, Get, Inject, Patch, Body, Req, UseGuards, Query, Post, Param } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { SchoolDocumentsService } from "./school-documents.service.js";
import { SchoolRequestsService } from "./school-requests.service.js";
import { InstitutionAgreementsService } from "./institution-agreements.service.js";
import { InstitutionProfileService } from "./institution-profile.service.js";
import { SchoolAuditService } from "./school-audit.service.js";
import { SchoolFeesService } from "./school-fees.service.js";

const profileSchema = z.object({ name: z.string().trim().min(2).max(180), town: z.string().trim().min(1).max(100), region: z.string().trim().min(1).max(100), division: z.string().trim().min(1).max(100) });
const feeAccountSchema = z.object({ studentId: z.string().uuid(), academicYearId: z.string().uuid(), amountDue: z.number().positive().max(1_000_000_000) });
const paymentSchema = z.object({ amount: z.number().positive().max(1_000_000_000), payerName: z.string().trim().min(2).max(180), method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE", "OTHER"]), reference: z.string().trim().max(100).optional() });
const reversalSchema = z.object({ reason: z.string().trim().min(5).max(500) });
const requestSchema = z.object({ title: z.string().trim().min(4).max(240), description: z.string().trim().max(2000).optional() });
const documentSchema = z.object({ fileName: z.string().trim().min(1).max(255), mimeType: z.enum(["application/pdf", "text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]), contentBase64: z.string().min(1).max(7_000_000) });

@ApiTags("school-workspace")
@ApiBearerAuth()
@Controller("v1/school-workspace")
@UseGuards(SchoolJwtGuard)
export class SchoolWorkspaceController {
  constructor(@Inject(SchoolDocumentsService) private readonly documentsService: SchoolDocumentsService, @Inject(SchoolRequestsService) private readonly requestsService: SchoolRequestsService, @Inject(InstitutionAgreementsService) private readonly agreementsService: InstitutionAgreementsService, @Inject(InstitutionProfileService) private readonly profileService: InstitutionProfileService, @Inject(SchoolAuditService) private readonly auditService: SchoolAuditService, @Inject(SchoolFeesService) private readonly feesService: SchoolFeesService) {}

  @Get("profile")
  @ApiOperation({ summary: "Read the authenticated tenant institution profile" })
  async profile(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    return this.profileService.get(actor.tenantId);
  }

  @Get("agreements")
  async institutionAgreements(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.agreementsService.list(actor.tenantId);
  }

  @Post("agreements/:id/respond")
  async respondToAgreement(@Req() request: SchoolRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ status: z.enum(["ACCEPTED", "REJECTED"]) }).safeParse(body); if (!parsed.success) throw new BadRequestException({ code: "INVALID_AGREEMENT_RESPONSE" });
    return this.agreementsService.respond(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", id, parsed.data.status);
  }

  @Post("agreements/:id/download")
  async downloadAgreement(@Req() request: SchoolRequest, @Param("id") id: string) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.agreementsService.download(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", id);
  }

  @Patch("profile")
  @ApiOperation({ summary: "Update school institution details" })
  async updateProfile(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = profileSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PROFILE", issues: parsed.error.issues });
    return this.profileService.update(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Get("audit")
  @ApiOperation({ summary: "List tenant audit events visible to school administrators" })
  async audit(@Req() request: SchoolRequest, @Query("page") rawPage?: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const page = Math.max(1, Math.min(5000, Number.parseInt(rawPage ?? "1", 10) || 1));
    const pageSize = 50;
    return this.auditService.list(actor.tenantId, page, pageSize);
  }

  @Get("fees")
  @ApiOperation({ summary: "List tenant fee accounts and recorded external payments" })
  async fees(@Req() request: SchoolRequest, @Query("academicYearId") academicYearId?: string, @Query("query") queryRaw?: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.feesService.list(actor.tenantId, academicYearId, queryRaw);
  }

  @Post("fees/accounts")
  @ApiOperation({ summary: "Create or update a school fee account for a learner and year" })
  async upsertFeeAccount(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = feeAccountSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_FEE_ACCOUNT", issues: parsed.error.issues });
    return this.feesService.upsertAccount(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Post("fees/accounts/:accountId/payments")
  @ApiOperation({ summary: "Record an external school payment and issue a receipt identifier" })
  async recordPayment(@Req() request: SchoolRequest, @Param("accountId") accountId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = paymentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT", issues: parsed.error.issues });
    return this.feesService.recordPayment(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", accountId, parsed.data);
  }

  @Post("fees/payments/:paymentId/reverse")
  @ApiOperation({ summary: "Reverse a recorded payment with an audit reason" })
  async reversePayment(@Req() request: SchoolRequest, @Param("paymentId") paymentId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reversalSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "REVERSAL_REASON_REQUIRED", issues: parsed.error.issues });
    return this.feesService.reversePayment(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", paymentId, parsed.data.reason);
  }

  @Get("requests")
  @ApiOperation({ summary: "List institution support and operations requests" })
  async requests(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.requestsService.list(actor.tenantId);
  }

  @Post("requests")
  @ApiOperation({ summary: "Create an institution operations request" })
  async createRequest(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.requestsService.create(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Patch("requests/:requestId")
  @ApiOperation({ summary: "Update the status of an institution request" })
  async updateRequest(@Req() request: SchoolRequest, @Param("requestId") requestId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]) }).safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST_STATUS" });
    return this.requestsService.update(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", requestId, parsed.data.status);
  }

  @Get("documents")
  @ApiOperation({ summary: "List private school documents available to the signed-in tenant member" })
  async documents(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.documentsService.list(actor.tenantId);
  }

  @Post("documents")
  @ApiOperation({ summary: "Upload a private school document" })
  async uploadDocument(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = documentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_DOCUMENT", issues: parsed.error.issues });
    const buffer = Buffer.from(parsed.data.contentBase64, "base64");
    if (!buffer.byteLength || buffer.byteLength > 5 * 1024 * 1024) throw new BadRequestException({ code: "DOCUMENT_TOO_LARGE", message: "School documents must be 5 MB or smaller." });
    return this.documentsService.upload({ tenantId: actor.tenantId, actorId: actor.memberId, requestId: request.headers["x-request-id"] ?? "not-provided", fileName: parsed.data.fileName, mimeType: parsed.data.mimeType, buffer });
  }

  @Post("documents/:assetId/download")
  @ApiOperation({ summary: "Issue a short lived private document download link" })
  async downloadDocument(@Req() request: SchoolRequest, @Param("assetId") assetId: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.documentsService.download(actor.tenantId, assetId);
  }

  @Post("documents/:assetId/delete")
  @ApiOperation({ summary: "Delete an institution document and its private object" })
  async deleteDocument(@Req() request: SchoolRequest, @Param("assetId") assetId: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.documentsService.delete(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", assetId);
  }
}
