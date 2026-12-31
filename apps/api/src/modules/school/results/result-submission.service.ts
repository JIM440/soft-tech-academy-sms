import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultSubmissionService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  submit(tenantId: string, actorId: string, role: string, requestId: string, runId: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["DRAFT", "RETURNED", "REOPENED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only a draft, returned, or reopened result can be submitted." });
      await this.assertRunSectionReady(tx, tenantId, run);
      const assessments = await tx.assessment.findMany({ where: { tenantId, periodId: run.periodId, offering: { classId: run.classId } }, select: { id: true, offeringId: true, maxMark: true, offering: { select: { teacherId: true } } } });
      if (!assessments.length) throw new ForbiddenException({ code: "NO_AUTHORIZED_ASSESSMENTS" });
      if (role === "TEACHER" && assessments.some((assessment) => assessment.offering.teacherId !== actorId)) throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "A teacher can submit only when every assessment in this class-period run is assigned to them." });
      const enrollments = await tx.enrollment.findMany({ where: { tenantId, classId: run.classId, academicYear: { periods: { some: { id: run.periodId } } }, status: "ACTIVE" }, select: { id: true } });
      const marks = await tx.mark.findMany({ where: { tenantId, assessmentId: { in: assessments.map((assessment) => assessment.id) }, enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) } }, select: { assessmentId: true, enrollmentId: true, score: true, status: true } });
      const present = new Set(marks.filter((mark) => mark.status !== "MISSING").map((mark) => `${mark.assessmentId}:${mark.enrollmentId}`));
      const missing = assessments.flatMap((assessment) => enrollments.filter((enrollment) => !present.has(`${assessment.id}:${enrollment.id}`)).map((enrollment) => ({ assessmentId: assessment.id, enrollmentId: enrollment.id })));
      if (missing.length) throw new ConflictException({ code: "RESULT_INCOMPLETE", message: "Every eligible learner and assessment needs an explicit score, absent, or exempt status before submission.", missingCount: missing.length });
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: run.status }, data: { status: "SUBMITTED", submittedAt: new Date(), version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_SUBMITTED", targetType: "ResultRun", targetId: run.id, requestId, metadata: { version: run.version + 1 } } });
      return { data: { id: run.id, status: "SUBMITTED", version: run.version + 1 } };
    });
  }

  private async assertRunSectionReady(tx: Prisma.TransactionClient, tenantId: string, run: { classId: string; periodId: string; sectionId: string | null }) {
    const [tenant, schoolClass, period] = await Promise.all([
      tx.tenant.findUnique({ where: { id: tenantId }, select: { academicSetupReviewRequired: true } }),
      tx.schoolClass.findFirst({ where: { id: run.classId, tenantId }, select: { sectionId: true } }),
      tx.academicPeriod.findFirst({ where: { id: run.periodId, tenantId }, select: { sectionId: true } }),
    ]);
    if (!tenant || !schoolClass || !period) throw new ForbiddenException({ code: "RESULT_CONTEXT_NOT_AVAILABLE" });
    if (tenant.academicSetupReviewRequired || !schoolClass.sectionId || schoolClass.sectionId !== period.sectionId) throw new ConflictException({ code: "SECTION_REVIEW_REQUIRED", message: "Resolve legacy section mappings and confirm the section configuration before using this result officially." });
    const section = await tx.academicSection.findFirst({ where: { id: schoolClass.sectionId, tenantId, state: "ACTIVE", configurationReviewed: true }, select: { id: true } });
    if (!section) throw new ConflictException({ code: "SECTION_CONFIGURATION_UNREVIEWED", message: "An administrator must review this section configuration before official results can proceed." });
    if (run.sectionId !== section.id) throw new ConflictException({ code: "RESULT_SECTION_MISMATCH", message: "Map this result run to the same reviewed section as its class and period." });
  }
}
