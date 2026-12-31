import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, Inject, Patch, Body, Req, UseGuards, Query, Post, Param, NotFoundException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "../../../prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { ObjectStorageService } from "../../../object-storage.service.js";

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
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  @Get("profile")
  @ApiOperation({ summary: "Read the authenticated tenant institution profile" })
  async profile(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    const data = await this.prisma.withTenant(actor.tenantId, (tx) => tx.tenant.findUnique({ where: { id: actor.tenantId }, select: { id: true, code: true, slug: true, name: true, town: true, region: true, division: true, status: true, logoAssetId: true, verifiedAt: true } }));
    if (!data) throw new ForbiddenException({ code: "TENANT_NOT_AVAILABLE" });
    return { data };
  }

  @Get("agreements")
  async institutionAgreements(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => ({ data: await tx.platformAgreementDocument.findMany({ where: { tenantId: actor.tenantId }, orderBy: [{ createdAt: "desc" }], take: 100, select: { id: true, title: true, version: true, terms: true, status: true, validFrom: true, validUntil: true, createdAt: true } }) }));
  }

  @Post("agreements/:id/respond")
  async respondToAgreement(@Req() request: SchoolRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ status: z.enum(["ACCEPTED", "REJECTED"]) }).safeParse(body); if (!parsed.success) throw new BadRequestException({ code: "INVALID_AGREEMENT_RESPONSE" });
    const existing = await this.prisma.withTenant(actor.tenantId, (tx) => tx.platformAgreementDocument.findFirst({ where: { id, tenantId: actor.tenantId, status: "ISSUED", validUntil: { gt: new Date() } }, select: { id: true, version: true } }));
    if (!existing) throw new NotFoundException({ code: "ISSUED_AGREEMENT_NOT_FOUND" });
    const changed = await this.prisma.withTenant(actor.tenantId, (tx) => tx.platformAgreementDocument.updateMany({ where: { id, tenantId: actor.tenantId, status: "ISSUED" }, data: { status: parsed.data.status, reviewedById: actor.memberId, reviewedAt: new Date() } }));
    if (!changed.count) throw new ConflictException({ code: "AGREEMENT_RESPONSE_CONFLICT" });
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: `INSTITUTION_AGREEMENT_${parsed.data.status}`, targetType: "PlatformAgreementDocument", targetId: id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { version: existing.version } } }));
    return { data: { id, status: parsed.data.status } };
  }

  @Post("agreements/:id/download")
  async downloadAgreement(@Req() request: SchoolRequest, @Param("id") id: string) {
    const actor = request.principal!; if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const agreement = await this.prisma.withTenant(actor.tenantId, (tx) => tx.platformAgreementDocument.findFirst({ where: { id, tenantId: actor.tenantId, status: { in: ["ISSUED", "ACCEPTED"] } }, select: { assetId: true, version: true } }));
    if (!agreement) throw new NotFoundException({ code: "AGREEMENT_NOT_AVAILABLE" }); const grant = await this.storage.issueDownloadGrant(actor.tenantId, agreement.assetId, 300); if (!grant) throw new NotFoundException({ code: "AGREEMENT_FILE_NOT_AVAILABLE" });
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "INSTITUTION_AGREEMENT_DOWNLOAD_GRANTED", targetType: "PlatformAgreementDocument", targetId: id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { version: agreement.version, expiresAt: grant.expiresAt } } }));
    return { data: grant };
  }

  @Patch("profile")
  @ApiOperation({ summary: "Update school institution details" })
  async updateProfile(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = profileSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PROFILE", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const data = await tx.tenant.update({ where: { id: actor.tenantId }, data: parsed.data, select: { id: true, code: true, slug: true, name: true, town: true, region: true, division: true, status: true, logoAssetId: true, verifiedAt: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_PROFILE_UPDATED", targetType: "Tenant", targetId: actor.tenantId, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data };
    });
  }

  @Get("audit")
  @ApiOperation({ summary: "List tenant audit events visible to school administrators" })
  async audit(@Req() request: SchoolRequest, @Query("page") rawPage?: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const page = Math.max(1, Math.min(5000, Number.parseInt(rawPage ?? "1", 10) || 1));
    const pageSize = 50;
    const [data, total] = await this.prisma.withTenant(actor.tenantId, async (tx) => Promise.all([
      tx.auditEvent.findMany({ where: { tenantId: actor.tenantId }, select: { id: true, action: true, targetType: true, targetId: true, reason: true, metadata: true, actorId: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
      tx.auditEvent.count({ where: { tenantId: actor.tenantId } }),
    ]));
    return { data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }

  @Get("fees")
  @ApiOperation({ summary: "List tenant fee accounts and recorded external payments" })
  async fees(@Req() request: SchoolRequest, @Query("academicYearId") academicYearId?: string, @Query("query") queryRaw?: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const query = queryRaw?.trim().slice(0, 100);
    const accounts = await this.prisma.withTenant(actor.tenantId, (tx) => tx.feeAccount.findMany({
      where: { tenantId: actor.tenantId, ...(academicYearId ? { academicYearId } : {}), ...(query ? { student: { OR: [{ matricule: { contains: query, mode: "insensitive" } }, { givenName: { contains: query, mode: "insensitive" } }, { familyName: { contains: query, mode: "insensitive" } }] } } : {}) },
      select: { id: true, studentId: true, academicYearId: true, amountDue: true, currency: true, student: { select: { matricule: true, givenName: true, familyName: true, enrollments: { where: { status: "ACTIVE" }, take: 1, select: { schoolClass: { select: { name: true } } } } } }, academicYear: { select: { name: true } }, payments: { orderBy: { createdAt: "desc" }, select: { id: true, amount: true, method: true, reference: true, payerName: true, recordedBy: true, status: true, reversalReason: true, createdAt: true } } }, orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }], take: 500,
    }));
    const recorderIds = [...new Set(accounts.flatMap((account) => account.payments.map((payment) => payment.recordedBy)))];
    const recorders = recorderIds.length ? await this.prisma.withTenant(actor.tenantId, (tx) => tx.tenantMember.findMany({ where: { tenantId: actor.tenantId, id: { in: recorderIds } }, select: { id: true, fullName: true } })) : [];
    const recorderNames = new Map(recorders.map((recorder) => [recorder.id, recorder.fullName]));
    return { data: accounts.map((account) => { const paid = account.payments.filter((payment) => payment.status === "POSTED").reduce((sum, payment) => sum + Number(payment.amount), 0); return { id: account.id, studentId: account.studentId, academicYearId: account.academicYearId, academicYear: account.academicYear.name, studentName: `${account.student.givenName} ${account.student.familyName}`, matricule: account.student.matricule, className: account.student.enrollments[0]?.schoolClass.name ?? null, amountDue: Number(account.amountDue), amountPaid: paid, balance: Math.max(0, Number(account.amountDue) - paid), currency: account.currency, payments: account.payments.map((payment) => ({ ...payment, recordedByName: recorderNames.get(payment.recordedBy) ?? null, amount: Number(payment.amount) })) }; }) };
  }

  @Post("fees/accounts")
  @ApiOperation({ summary: "Create or update a school fee account for a learner and year" })
  async upsertFeeAccount(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = feeAccountSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_FEE_ACCOUNT", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const [student, year] = await Promise.all([tx.student.findFirst({ where: { id: parsed.data.studentId, tenantId: actor.tenantId }, select: { id: true } }), tx.academicYear.findFirst({ where: { id: parsed.data.academicYearId, tenantId: actor.tenantId }, select: { id: true } })]);
      if (!student || !year) throw new NotFoundException({ code: "FEE_CONTEXT_NOT_FOUND" });
      const account = await tx.feeAccount.upsert({ where: { tenantId_studentId_academicYearId: { tenantId: actor.tenantId, studentId: student.id, academicYearId: year.id } }, create: { tenantId: actor.tenantId, studentId: student.id, academicYearId: year.id, amountDue: parsed.data.amountDue }, update: { amountDue: parsed.data.amountDue } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "FEE_ACCOUNT_CONFIGURED", targetType: "FeeAccount", targetId: account.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { studentId: student.id, academicYearId: year.id } } });
      return { data: account };
    });
  }

  @Post("fees/accounts/:accountId/payments")
  @ApiOperation({ summary: "Record an external school payment and issue a receipt identifier" })
  async recordPayment(@Req() request: SchoolRequest, @Param("accountId") accountId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = paymentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const account = await tx.feeAccount.findFirst({ where: { id: accountId, tenantId: actor.tenantId }, select: { id: true, amountDue: true, payments: { where: { status: "POSTED" }, select: { amount: true } } } });
      if (!account) throw new NotFoundException({ code: "FEE_ACCOUNT_NOT_FOUND" });
      const paid = account.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
      if (paid + parsed.data.amount > Number(account.amountDue)) throw new ConflictException({ code: "PAYMENT_EXCEEDS_BALANCE", message: "Payment cannot exceed the current account balance." });
      const payment = await tx.feePayment.create({ data: { tenantId: actor.tenantId, accountId, amount: parsed.data.amount, payerName: parsed.data.payerName, method: parsed.data.method, ...(parsed.data.reference ? { reference: parsed.data.reference } : {}), recordedBy: actor.memberId }, select: { id: true, amount: true, payerName: true, method: true, reference: true, status: true, createdAt: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "FEE_PAYMENT_RECORDED", targetType: "FeePayment", targetId: payment.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { accountId, amount: parsed.data.amount, payerName: parsed.data.payerName, method: parsed.data.method } } });
      return { data: { ...payment, amount: Number(payment.amount), receiptNumber: `R-${payment.id.slice(0, 8).toUpperCase()}` } };
    });
  }

  @Post("fees/payments/:paymentId/reverse")
  @ApiOperation({ summary: "Reverse a recorded payment with an audit reason" })
  async reversePayment(@Req() request: SchoolRequest, @Param("paymentId") paymentId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reversalSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "REVERSAL_REASON_REQUIRED", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const changed = await tx.feePayment.updateMany({ where: { id: paymentId, tenantId: actor.tenantId, status: "POSTED" }, data: { status: "REVERSED", reversedBy: actor.memberId, reversalReason: parsed.data.reason, reversedAt: new Date() } });
      if (changed.count !== 1) throw new ConflictException({ code: "PAYMENT_NOT_REVERSIBLE" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "FEE_PAYMENT_REVERSED", targetType: "FeePayment", targetId: paymentId, reason: parsed.data.reason, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: { id: paymentId, status: "REVERSED" } };
    });
  }

  @Get("requests")
  @ApiOperation({ summary: "List institution support and operations requests" })
  async requests(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const data = await this.prisma.withTenant(actor.tenantId, (tx) => tx.schoolRequest.findMany({ where: { tenantId: actor.tenantId }, select: { id: true, title: true, description: true, status: true, createdBy: true, updatedBy: true, createdAt: true, updatedAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 }));
    return { data };
  }

  @Post("requests")
  @ApiOperation({ summary: "Create an institution operations request" })
  async createRequest(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const data = await tx.schoolRequest.create({ data: { tenantId: actor.tenantId, title: parsed.data.title, ...(parsed.data.description ? { description: parsed.data.description } : {}), createdBy: actor.memberId }, select: { id: true, title: true, description: true, status: true, createdBy: true, createdAt: true, updatedAt: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_REQUEST_CREATED", targetType: "SchoolRequest", targetId: data.id, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data };
    });
  }

  @Patch("requests/:requestId")
  @ApiOperation({ summary: "Update the status of an institution request" })
  async updateRequest(@Req() request: SchoolRequest, @Param("requestId") requestId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]) }).safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST_STATUS" });
    const changed = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const result = await tx.schoolRequest.updateMany({ where: { id: requestId, tenantId: actor.tenantId }, data: { status: parsed.data.status, updatedBy: actor.memberId } });
      if (result.count !== 1) throw new NotFoundException({ code: "REQUEST_NOT_FOUND" });
      const data = await tx.schoolRequest.findUniqueOrThrow({ where: { tenantId_id: { tenantId: actor.tenantId, id: requestId } }, select: { id: true, status: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_REQUEST_STATUS_CHANGED", targetType: "SchoolRequest", targetId: requestId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { status: data.status } } });
      return data;
    });
    return { data: changed };
  }

  @Get("documents")
  @ApiOperation({ summary: "List private school documents available to the signed-in tenant member" })
  async documents(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const data = await this.prisma.withTenant(actor.tenantId, (tx) => tx.mediaAsset.findMany({ where: { tenantId: actor.tenantId, purpose: "school-document" }, select: { id: true, originalName: true, mimeType: true, bytes: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 }));
    return { data: data.map((asset) => ({ ...asset, bytes: asset.bytes.toString() })) };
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
    const asset = await this.storage.uploadPrivate({ tenantId: actor.tenantId, purpose: "school-document", mimeType: parsed.data.mimeType, resourceType: "raw", originalName: parsed.data.fileName, buffer });
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_DOCUMENT_UPLOADED", targetType: "MediaAsset", targetId: asset.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { mimeType: asset.mimeType, bytes: asset.bytes } } }));
    return { data: asset };
  }

  @Post("documents/:assetId/download")
  @ApiOperation({ summary: "Issue a short lived private document download link" })
  async downloadDocument(@Req() request: SchoolRequest, @Param("assetId") assetId: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const exists = await this.prisma.withTenant(actor.tenantId, (tx) => tx.mediaAsset.findFirst({ where: { id: assetId, tenantId: actor.tenantId, purpose: "school-document" }, select: { id: true } }));
    if (!exists) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    const grant = await this.storage.issueDownloadGrant(actor.tenantId, assetId, 300);
    if (!grant) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    return { data: grant };
  }

  @Post("documents/:assetId/delete")
  @ApiOperation({ summary: "Delete an institution document and its private object" })
  async deleteDocument(@Req() request: SchoolRequest, @Param("assetId") assetId: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const deleted = await this.storage.deletePrivate(actor.tenantId, assetId);
    if (!deleted) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND" });
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_DOCUMENT_DELETED", targetType: "MediaAsset", targetId: assetId, requestId: request.headers["x-request-id"] ?? "not-provided" } }));
    return { data: { id: assetId, deleted: true } };
  }
}
