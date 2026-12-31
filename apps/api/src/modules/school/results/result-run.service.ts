import { ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultRunService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  create(tenantId: string, actorId: string, requestId: string, classId: string, periodId: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const [schoolClass, period] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: classId, tenantId, active: true }, select: { id: true, name: true } }),
        tx.academicPeriod.findFirst({ where: { id: periodId, tenantId }, select: { id: true, name: true, academicYearId: true, academicYear: { select: { name: true } } } }),
      ]);
      if (!schoolClass || !period) throw new ForbiddenException({ code: "RESULT_CONTEXT_NOT_AVAILABLE" });
      const sectionId = await this.assertSectionReady(tx, tenantId, schoolClass.id, period.id);
      const assessmentCount = await tx.assessment.count({ where: { tenantId, periodId: period.id, offering: { classId: schoolClass.id, active: true } } });
      if (!assessmentCount) throw new ConflictException({ code: "NO_ASSESSMENTS", message: "Configure at least one active assessment for this class and period first." });
      const enrollmentCount = await tx.enrollment.count({ where: { tenantId, classId: schoolClass.id, academicYearId: period.academicYearId, status: "ACTIVE" } });
      if (!enrollmentCount) throw new ConflictException({ code: "NO_ACTIVE_ENROLLMENTS", message: "This class has no active learners in the selected academic year." });
      const existing = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId, periodId: period.id, classId: schoolClass.id } }, select: { id: true, status: true, version: true } });
      if (existing) return { data: { ...existing, created: false, className: schoolClass.name, periodName: period.name, academicYear: period.academicYear.name } };
      const run = await tx.resultRun.create({ data: { tenantId, sectionId, periodId: period.id, classId: schoolClass.id }, select: { id: true, status: true, version: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_RUN_CREATED", targetType: "ResultRun", targetId: run.id, requestId, metadata: { classId: schoolClass.id, periodId: period.id } } });
      return { data: { ...run, created: true, className: schoolClass.name, periodName: period.name, academicYear: period.academicYear.name } };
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
}
