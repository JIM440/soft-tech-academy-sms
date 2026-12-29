import { Body, BadRequestException, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import type { Prisma } from "./generated/prisma/client.js";
import { PrismaService } from "./prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";

const reasonSchema = z.object({ reason: z.string().trim().min(5).max(500).optional() });
const createRunSchema = z.object({ classId: z.string().uuid(), periodId: z.string().uuid() });
const finalRoles = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-results")
@Controller("v1/results")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ResultWorkflowController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post("runs")
  @ApiOperation({ summary: "Create or retrieve a draft result run for a configured class and period" })
  async createRun(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = createRunSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_RESULT_CONTEXT", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const [schoolClass, period] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: parsed.data.classId, tenantId: actor.tenantId, active: true }, select: { id: true, name: true } }),
        tx.academicPeriod.findFirst({ where: { id: parsed.data.periodId, tenantId: actor.tenantId }, select: { id: true, name: true, academicYearId: true, academicYear: { select: { name: true } } } }),
      ]);
      if (!schoolClass || !period) throw new ForbiddenException({ code: "RESULT_CONTEXT_NOT_AVAILABLE" });
      const sectionId = await this.assertSectionReady(tx, actor.tenantId, schoolClass.id, period.id);
      const assessmentCount = await tx.assessment.count({ where: { tenantId: actor.tenantId, periodId: period.id, offering: { classId: schoolClass.id, active: true } } });
      if (!assessmentCount) throw new ConflictException({ code: "NO_ASSESSMENTS", message: "Configure at least one active assessment for this class and period first." });
      const enrollmentCount = await tx.enrollment.count({ where: { tenantId: actor.tenantId, classId: schoolClass.id, academicYearId: period.academicYearId, status: "ACTIVE" } });
      if (!enrollmentCount) throw new ConflictException({ code: "NO_ACTIVE_ENROLLMENTS", message: "This class has no active learners in the selected academic year." });
      const existing = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: actor.tenantId, periodId: period.id, classId: schoolClass.id } }, select: { id: true, status: true, version: true } });
      if (existing) return { data: { ...existing, created: false, className: schoolClass.name, periodName: period.name, academicYear: period.academicYear.name } };
      const run = await tx.resultRun.create({ data: { tenantId: actor.tenantId, sectionId, periodId: period.id, classId: schoolClass.id }, select: { id: true, status: true, version: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_RUN_CREATED", targetType: "ResultRun", targetId: run.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { classId: schoolClass.id, periodId: period.id } } });
      return { data: { ...run, created: true, className: schoolClass.name, periodName: period.name, academicYear: period.academicYear.name } };
    });
  }

  @Get("options")
  @ApiOperation({ summary: "List authorized class and period choices for result work" })
  async options(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER", "TEACHER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => {
      const classWhere = { tenantId: actor.tenantId, active: true, ...(actor.role === "TEACHER" ? { offerings: { some: { teacherId: actor.memberId, active: true } } } : {}) };
      const [classes, periods, academicYears] = await Promise.all([
        tx.schoolClass.findMany({ where: classWhere, select: { id: true, name: true, level: true, sectionId: true }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
        tx.academicPeriod.findMany({ where: { tenantId: actor.tenantId }, select: { id: true, name: true, sectionId: true, academicYearId: true, academicYear: { select: { name: true, active: true } } }, orderBy: [{ academicYear: { startsOn: "desc" } }, { position: "asc" }] }),
        tx.academicYear.findMany({ where: { tenantId: actor.tenantId }, select: { id: true, name: true, active: true, sectionId: true }, orderBy: [{ active: "desc" }, { startsOn: "desc" }] }),
      ]);
      return { data: { classes, periods, academicYears } };
    });
  }

  @Post(":runId/submit")
  @ApiOperation({ summary: "Submit complete class-period marks for academic review" })
  async submit(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles, "TEACHER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId: actor.tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["DRAFT", "RETURNED", "REOPENED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only a draft, returned, or reopened result can be submitted." });
      await this.assertRunSectionReady(tx, actor.tenantId, run);
      const assessments = await tx.assessment.findMany({ where: { tenantId: actor.tenantId, periodId: run.periodId, offering: { classId: run.classId } }, select: { id: true, offeringId: true, maxMark: true, offering: { select: { teacherId: true } } } });
      if (!assessments.length) throw new ForbiddenException({ code: "NO_AUTHORIZED_ASSESSMENTS" });
      if (actor.role === "TEACHER" && assessments.some((assessment) => assessment.offering.teacherId !== actor.memberId)) throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "A teacher can submit only when every assessment in this class-period run is assigned to them." });
      const enrollments = await tx.enrollment.findMany({ where: { tenantId: actor.tenantId, classId: run.classId, academicYear: { periods: { some: { id: run.periodId } } }, status: "ACTIVE" }, select: { id: true } });
      const marks = await tx.mark.findMany({ where: { tenantId: actor.tenantId, assessmentId: { in: assessments.map((assessment) => assessment.id) }, enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) } }, select: { assessmentId: true, enrollmentId: true, score: true, status: true } });
      const present = new Set(marks.filter((mark) => mark.status !== "MISSING").map((mark) => `${mark.assessmentId}:${mark.enrollmentId}`));
      const missing = assessments.flatMap((assessment) => enrollments.filter((enrollment) => !present.has(`${assessment.id}:${enrollment.id}`)).map((enrollment) => ({ assessmentId: assessment.id, enrollmentId: enrollment.id })));
      if (missing.length) throw new ConflictException({ code: "RESULT_INCOMPLETE", message: "Every eligible learner and assessment needs an explicit score, absent, or exempt status before submission.", missingCount: missing.length });
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId: actor.tenantId, version: run.version, status: run.status }, data: { status: "SUBMITTED", submittedAt: new Date(), version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_SUBMITTED", targetType: "ResultRun", targetId: run.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { version: run.version + 1 } } });
      return { data: { id: run.id, status: "SUBMITTED", version: run.version + 1 } };
    });
  }

  @Post(":runId/review")
  @ApiOperation({ summary: "Record an examination officer review recommendation" })
  async review(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId: actor.tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (run.status !== "SUBMITTED") throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted results can be reviewed." });
      await this.assertRunSectionReady(tx, actor.tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId: actor.tenantId, version: run.version, status: "SUBMITTED" }, data: { status: "REVIEWED", reviewedAt: new Date(), reviewedBy: actor.memberId, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_REVIEW_RECOMMENDED", targetType: "ResultRun", targetId: run.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { version: run.version + 1 } } });
      return { data: { id: run.id, status: "REVIEWED", version: run.version + 1 } };
    });
  }

  @Post(":runId/return")
  @ApiOperation({ summary: "Return a submitted result for correction with a required reason" })
  async returnForCorrection(@Req() request: SchoolRequest, @Param("runId") runId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...finalRoles, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reasonSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.reason) throw new BadRequestException({ code: "RETURN_REASON_REQUIRED", message: "Provide a correction reason of at least five characters." });
    const reason = parsed.data.reason;
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId: actor.tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["SUBMITTED", "REVIEWED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted or reviewed results can be returned." });
      await this.assertRunSectionReady(tx, actor.tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId: actor.tenantId, version: run.version, status: run.status }, data: { status: "RETURNED", returnedAt: new Date(), returnedBy: actor.memberId, returnReason: reason, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_RETURNED", targetType: "ResultRun", targetId: run.id, reason, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { previousStatus: run.status, version: run.version + 1 } } });
      return { data: { id: run.id, status: "RETURNED", version: run.version + 1 } };
    });
  }

  @Post(":runId/approve")
  @ApiOperation({ summary: "Approve a submitted result and freeze an immutable result snapshot" })
  async approve(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (!finalRoles.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Only a school administrator or principal can approve results." });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId: actor.tenantId }, include: { period: { select: { academicYearId: true } } } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["SUBMITTED", "REVIEWED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted or reviewed results can be approved." });
      const sectionId = await this.assertRunSectionReady(tx, actor.tenantId, run);
      const enrollments = await tx.enrollment.findMany({ where: { tenantId: actor.tenantId, classId: run.classId, academicYearId: run.period.academicYearId, status: "ACTIVE" }, select: { id: true, studentId: true, student: { select: { matricule: true, givenName: true, familyName: true } } } });
      const assessments = await tx.assessment.findMany({ where: { tenantId: actor.tenantId, periodId: run.periodId, offering: { classId: run.classId } }, select: { id: true, name: true, maxMark: true, weight: true, offering: { select: { coefficient: true, subject: { select: { code: true, name: true } } } } }, orderBy: { position: "asc" } });
      const marks = await tx.mark.findMany({ where: { tenantId: actor.tenantId, assessmentId: { in: assessments.map((item) => item.id) }, enrollmentId: { in: enrollments.map((item) => item.id) } }, select: { assessmentId: true, enrollmentId: true, score: true, status: true, version: true } });
      const payload = {
        resultRunId: run.id, version: run.version + 1, approvedAt: new Date().toISOString(),
        periodId: run.periodId, classId: run.classId,
        assessments: assessments.map((item) => ({ id: item.id, name: item.name, maxMark: Number(item.maxMark), weight: Number(item.weight), subject: item.offering.subject, coefficient: Number(item.offering.coefficient) })),
        learners: enrollments.map((enrollment) => ({ enrollmentId: enrollment.id, studentId: enrollment.studentId, matricule: enrollment.student.matricule, fullName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, marks: marks.filter((mark) => mark.enrollmentId === enrollment.id).map((mark) => ({ assessmentId: mark.assessmentId, score: mark.score === null ? null : Number(mark.score), status: mark.status, sourceVersion: mark.version })) })),
      };
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId: actor.tenantId, version: run.version, status: run.status }, data: { status: "APPROVED", approvedAt: new Date(), approvedBy: actor.memberId, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.resultSnapshot.create({ data: { tenantId: actor.tenantId, sectionId, resultRunId: run.id, version: run.version + 1, createdBy: actor.memberId, payload } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_APPROVED", targetType: "ResultRun", targetId: run.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { version: run.version + 1, learnerCount: enrollments.length, assessmentCount: assessments.length } } });
      return { data: { id: run.id, status: "APPROVED", version: run.version + 1, snapshotVersion: run.version + 1 } };
    });
  }

  @Post(":runId/publish")
  @ApiOperation({ summary: "Publish an approved result snapshot to authorized parent and learner views" })
  async publish(@Req() request: SchoolRequest, @Param("runId") runId: string) {
    const actor = request.principal!;
    if (!finalRoles.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.transition(actor.tenantId, actor.memberId, runId, "APPROVED", "PUBLISHED", "RESULT_PUBLISHED", true);
  }

  @Post(":runId/reopen")
  @ApiOperation({ summary: "Reopen a locked result run with an audited reason" })
  async reopen(@Req() request: SchoolRequest, @Param("runId") runId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!finalRoles.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = reasonSchema.safeParse(raw);
    const reason = parsed.success ? parsed.data.reason ?? "" : "";
    if (!reason) throw new BadRequestException({ code: "REOPEN_REASON_REQUIRED", message: "Provide a reason of at least five characters." });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId: actor.tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["APPROVED", "PUBLISHED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only an approved or published result can be reopened." });
      await this.assertRunSectionReady(tx, actor.tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId: actor.tenantId, version: run.version, status: run.status }, data: { status: "REOPENED", reopenedAt: new Date(), reopenReason: reason, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "RESULT_REOPENED", targetType: "ResultRun", targetId: run.id, reason, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { previousStatus: run.status, version: run.version + 1 } } });
      return { data: { id: run.id, status: "REOPENED", version: run.version + 1 } };
    });
  }

  private async transition(tenantId: string, actorId: string, runId: string, expected: "APPROVED", next: "PUBLISHED", action: string, requireSnapshot: boolean) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (run.status !== expected) throw new ConflictException({ code: "RESULT_STATE_INVALID" });
      await this.assertRunSectionReady(tx, tenantId, run);
      if (requireSnapshot && !(await tx.resultSnapshot.findFirst({ where: { tenantId, resultRunId: run.id, version: run.version } }))) throw new ConflictException({ code: "APPROVED_SNAPSHOT_MISSING" });
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: expected }, data: { status: next, publishedAt: new Date(), version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action, targetType: "ResultRun", targetId: run.id, requestId: "not-provided", metadata: { version: run.version + 1 } } });
      return { data: { id: run.id, status: next, version: run.version + 1 } };
    });
  }

  private async assertSectionReady(tx: Prisma.TransactionClient, tenantId: string, classId: string, periodId: string): Promise<string> {
    const [tenant, schoolClass, period] = await Promise.all([
      tx.tenant.findUnique({ where: { id: tenantId }, select: { academicSetupReviewRequired: true } }),
      tx.schoolClass.findFirst({ where: { id: classId, tenantId }, select: { sectionId: true } }),
      tx.academicPeriod.findFirst({ where: { id: periodId, tenantId }, select: { sectionId: true } }),
    ]);
    if (!tenant || !schoolClass || !period) throw new ForbiddenException({ code: "RESULT_CONTEXT_NOT_AVAILABLE" });
    if (tenant.academicSetupReviewRequired || !schoolClass.sectionId || schoolClass.sectionId !== period.sectionId) throw new ConflictException({ code: "SECTION_REVIEW_REQUIRED", message: "Resolve legacy section mappings and confirm the section configuration before using this result officially." });
    const section = await tx.academicSection.findFirst({ where: { id: schoolClass.sectionId, tenantId, state: "ACTIVE", configurationReviewed: true }, select: { id: true } });
    if (!section) throw new ConflictException({ code: "SECTION_CONFIGURATION_UNREVIEWED", message: "An administrator must review this section configuration before official results can proceed." });
    return section.id;
  }

  private async assertRunSectionReady(tx: Prisma.TransactionClient, tenantId: string, run: { classId: string; periodId: string; sectionId: string | null }) {
    const sectionId = await this.assertSectionReady(tx, tenantId, run.classId, run.periodId);
    if (run.sectionId !== sectionId) throw new ConflictException({ code: "RESULT_SECTION_MISMATCH", message: "Map this result run to the same reviewed section as its class and period." });
    return sectionId;
  }
}
