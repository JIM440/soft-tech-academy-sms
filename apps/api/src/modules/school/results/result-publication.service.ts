import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultPublicationService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  publish(tenantId: string, actorId: string, runId: string) {
    return this.transition(tenantId, actorId, runId, "APPROVED", "PUBLISHED", "RESULT_PUBLISHED", true);
  }

  async reopen(tenantId: string, actorId: string, runId: string, reason: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["APPROVED", "PUBLISHED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only an approved or published result can be reopened." });
      await this.assertRunSectionReady(tx, tenantId, run);
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: run.status }, data: { status: "REOPENED", reopenedAt: new Date(), reopenReason: reason, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_REOPENED", targetType: "ResultRun", targetId: run.id, reason, requestId: "not-provided", metadata: { previousStatus: run.status, version: run.version + 1 } } });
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

  private async assertRunSectionReady(tx: Prisma.TransactionClient, tenantId: string, run: { classId: string; periodId: string; sectionId: string | null }) {
    const [tenant, schoolClass, period] = await Promise.all([
      tx.tenant.findUnique({ where: { id: tenantId }, select: { academicSetupReviewRequired: true } }),
      tx.schoolClass.findFirst({ where: { id: run.classId, tenantId }, select: { sectionId: true } }),
      tx.academicPeriod.findFirst({ where: { id: run.periodId, tenantId }, select: { sectionId: true } }),
    ]);
    if (!tenant || !schoolClass || !period) throw new BadRequestException({ code: "RESULT_CONTEXT_NOT_AVAILABLE" });
    if (tenant.academicSetupReviewRequired || !schoolClass.sectionId || schoolClass.sectionId !== period.sectionId) throw new ConflictException({ code: "SECTION_REVIEW_REQUIRED", message: "Resolve legacy section mappings and confirm the section configuration before using this result officially." });
    const section = await tx.academicSection.findFirst({ where: { id: schoolClass.sectionId, tenantId, state: "ACTIVE", configurationReviewed: true }, select: { id: true } });
    if (!section) throw new ConflictException({ code: "SECTION_CONFIGURATION_UNREVIEWED", message: "An administrator must review this section configuration before official results can proceed." });
    if (run.sectionId !== section.id) throw new ConflictException({ code: "RESULT_SECTION_MISMATCH", message: "Map this result run to the same reviewed section as its class and period." });
  }
}
