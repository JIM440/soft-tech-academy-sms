import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultReconciliationService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(tenantId: string, runId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId }, select: { id: true, sectionId: true } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      const snapshots = await tx.resultSnapshot.findMany({ where: { tenantId, resultRunId: runId }, orderBy: { version: "desc" }, take: 2, select: { version: true, sectionId: true, payload: true, createdAt: true } });
      const current = snapshots[0];
      const previous = snapshots[1];
      if (!current || current.sectionId !== run.sectionId) return { data: { hasSnapshot: false, hasPrevious: false, changedMarks: [], changedSummaries: [] } };
      type SnapshotLearner = { enrollmentId: string; studentId: string; matricule: string; fullName: string; summary?: unknown; marks: { assessmentId: string; score: number | null; competencyCode?: string | null; status: string }[] };
      type SnapshotPayload = { learners?: SnapshotLearner[]; classStatistics?: unknown };
      const currentPayload = current.payload as SnapshotPayload;
      const previousPayload = previous?.payload as SnapshotPayload | undefined;
      if (!previous || previous.sectionId !== run.sectionId) return { data: { hasSnapshot: true, hasPrevious: false, currentVersion: current.version, currentCreatedAt: current.createdAt, classStatistics: currentPayload.classStatistics ?? null, changedMarks: [], changedSummaries: [] } };
      const previousByEnrollment = new Map((previousPayload?.learners ?? []).map((learner) => [learner.enrollmentId, learner]));
      const changedMarks = (currentPayload.learners ?? []).flatMap((learner) => {
        const oldMarks = new Map((previousByEnrollment.get(learner.enrollmentId)?.marks ?? []).map((mark) => [mark.assessmentId, mark]));
        return learner.marks.flatMap((mark) => {
          const old = oldMarks.get(mark.assessmentId);
          if (old && old.score === mark.score && old.competencyCode === mark.competencyCode && old.status === mark.status) return [];
          return [{ enrollmentId: learner.enrollmentId, matricule: learner.matricule, fullName: learner.fullName, assessmentId: mark.assessmentId, previous: old ? { score: old.score, competencyCode: old.competencyCode ?? null, status: old.status } : null, current: { score: mark.score, competencyCode: mark.competencyCode ?? null, status: mark.status } }];
        });
      });
      const changedSummaries = (currentPayload.learners ?? []).flatMap((learner) => {
        const old = previousByEnrollment.get(learner.enrollmentId)?.summary;
        if (JSON.stringify(old ?? null) === JSON.stringify(learner.summary ?? null)) return [];
        return [{ enrollmentId: learner.enrollmentId, matricule: learner.matricule, fullName: learner.fullName, previous: old ?? null, current: learner.summary ?? null }];
      });
      return { data: { hasSnapshot: true, hasPrevious: true, previousVersion: previous.version, currentVersion: current.version, previousCreatedAt: previous.createdAt, currentCreatedAt: current.createdAt, changedMarkCount: changedMarks.length, changedSummaryCount: changedSummaries.length, changedMarks: changedMarks.slice(0, 100), changedSummaries: changedSummaries.slice(0, 100), previousClassStatistics: previousPayload?.classStatistics ?? null, classStatistics: currentPayload.classStatistics ?? null } };
    });
  }
}
