import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultReviewService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  review(tenantId: string, actorId: string, requestId: string, runId: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (run.status !== "SUBMITTED") throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted results can be reviewed." });
      await this.assertRunSectionReady(tx, tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: "SUBMITTED" }, data: { status: "REVIEWED", reviewedAt: new Date(), reviewedBy: actorId, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_REVIEW_RECOMMENDED", targetType: "ResultRun", targetId: run.id, requestId, metadata: { version: run.version + 1 } } });
      return { data: { id: run.id, status: "REVIEWED", version: run.version + 1 } };
    });
  }

  returnForCorrection(tenantId: string, actorId: string, requestId: string, runId: string, reason: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["SUBMITTED", "REVIEWED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted or reviewed results can be returned." });
      await this.assertRunSectionReady(tx, tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: run.status }, data: { status: "RETURNED", returnedAt: new Date(), returnedBy: actorId, returnReason: reason, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_RETURNED", targetType: "ResultRun", targetId: run.id, reason, requestId, metadata: { previousStatus: run.status, version: run.version + 1 } } });
      return { data: { id: run.id, status: "RETURNED", version: run.version + 1 } };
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
