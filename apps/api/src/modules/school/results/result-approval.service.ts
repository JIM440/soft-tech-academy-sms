import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class ResultApprovalService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  approve(tenantId: string, actorId: string, requestId: string, runId: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const run = await tx.resultRun.findFirst({ where: { id: runId, tenantId }, include: { period: { select: { academicYearId: true } } } });
      if (!run) throw new NotFoundException({ code: "RESULT_RUN_NOT_FOUND" });
      if (!["SUBMITTED", "REVIEWED"].includes(run.status)) throw new ConflictException({ code: "RESULT_STATE_INVALID", message: "Only submitted or reviewed results can be approved." });
      const sectionId = await this.assertRunSectionReady(tx, tenantId, run);
      const enrollments = await tx.enrollment.findMany({ where: { tenantId, classId: run.classId, academicYearId: run.period.academicYearId, status: "ACTIVE" }, select: { id: true, studentId: true, student: { select: { matricule: true, givenName: true, familyName: true } } } });
      const assessments = await tx.assessment.findMany({ where: { tenantId, periodId: run.periodId, offering: { classId: run.classId } }, select: { id: true, name: true, maxMark: true, weight: true, offering: { select: { coefficient: true, subject: { select: { code: true, name: true } } } } }, orderBy: { position: "asc" } });
      const marks = await tx.mark.findMany({ where: { tenantId, assessmentId: { in: assessments.map((item) => item.id) }, enrollmentId: { in: enrollments.map((item) => item.id) } }, select: { assessmentId: true, enrollmentId: true, score: true, competencyCode: true, status: true, version: true } });
      const gradingPolicy = await tx.gradingPolicy.findFirst({ where: { tenantId, sectionId }, orderBy: { version: "desc" }, select: { id: true, version: true, assessmentMode: true, config: true } });
      const commentBank = await tx.academicComment.findMany({ where: { tenantId, sectionId, active: true }, orderBy: [{ code: "asc" }, { language: "asc" }] });
      const policyConfig = gradingPolicy?.config as { passingPercent?: number; promotionPassPercent?: number; honourRoll?: { enabled: boolean; minimumPercent: number; minimumRank: number | null; requiresPromotionEligibility: boolean }; gradeBands?: { label: string; minimumPercent: number }[]; competencyLevels?: { code: string; label: string; rank: number; percentValue?: number }[] } | undefined;
      const gradeBands = [...(policyConfig?.gradeBands ?? [])].sort((left, right) => right.minimumPercent - left.minimumPercent);
      const competencyLevels = policyConfig?.competencyLevels ?? [];
      const gradeFor = (percent: number) => gradeBands.find((band) => percent >= band.minimumPercent)?.label ?? null;
      type LearnerSummary = { subjects: { code: string; name: string; coefficient: number; averagePercent: number; grade: string | null; passed: boolean }[]; overallPercent: number | null; overallGrade: string | null; passedSubjects: number; assessedSubjects: number; promotionEligible: boolean; rank: number | null; honourRoll?: boolean; comments?: { en: string | null; fr: string | null } };
      const summaries = new Map<string, LearnerSummary>(enrollments.map((enrollment) => {
        const bySubject = new Map<string, { code: string; name: string; coefficient: number; weightedTotal: number; weightTotal: number }>();
        for (const assessment of assessments) {
          const mark = marks.find((item) => item.enrollmentId === enrollment.id && item.assessmentId === assessment.id);
          if (!mark || mark.status !== "SCORED") continue;
          let percent: number | null = null;
          if (mark.score !== null) percent = Number(mark.score) / Number(assessment.maxMark) * 100;
          else if (mark.competencyCode) {
            const level = competencyLevels.find((item) => item.code === mark.competencyCode);
            if (level) { const maxRank = Math.max(...competencyLevels.map((item) => item.rank)); percent = level.percentValue ?? (maxRank <= 1 ? 100 : (level.rank - 1) / (maxRank - 1) * 100); }
          }
          if (percent === null) continue;
          const key = assessment.offering.subject.code;
          const subject = bySubject.get(key) ?? { code: key, name: assessment.offering.subject.name, coefficient: Number(assessment.offering.coefficient), weightedTotal: 0, weightTotal: 0 };
          subject.weightedTotal += percent * Number(assessment.weight);
          subject.weightTotal += Number(assessment.weight);
          bySubject.set(key, subject);
        }
        const subjects = [...bySubject.values()].filter((subject) => subject.weightTotal > 0).map((subject) => {
          const averagePercent = subject.weightedTotal / subject.weightTotal;
          return { code: subject.code, name: subject.name, coefficient: subject.coefficient, averagePercent: Number(averagePercent.toFixed(2)), grade: gradeFor(averagePercent), passed: averagePercent >= (policyConfig?.passingPercent ?? 50) };
        });
        const coefficientTotal = subjects.reduce((total, subject) => total + subject.coefficient, 0);
        const overallPercent = coefficientTotal > 0 ? subjects.reduce((total, subject) => total + subject.averagePercent * subject.coefficient, 0) / coefficientTotal : null;
        const passedSubjects = subjects.filter((subject) => subject.passed).length;
        const promotionEligible = subjects.length > 0 && passedSubjects / subjects.length * 100 >= (policyConfig?.promotionPassPercent ?? 50);
        return [enrollment.id, { subjects, overallPercent: overallPercent === null ? null : Number(overallPercent.toFixed(2)), overallGrade: overallPercent === null ? null : gradeFor(overallPercent), passedSubjects, assessedSubjects: subjects.length, promotionEligible, rank: null as number | null }];
      }));
      const orderedRankings = [...summaries.entries()].filter(([, summary]) => summary.overallPercent !== null).sort((left, right) => right[1].overallPercent! - left[1].overallPercent!);
      let previousPercent: number | null = null;
      let rank = 0;
      orderedRankings.forEach(([enrollmentId, summary], index) => {
        if (summary.overallPercent !== previousPercent) rank = index + 1;
        previousPercent = summary.overallPercent;
        summaries.set(enrollmentId, { ...summary, rank });
      });
      const honourPolicy = policyConfig?.honourRoll ?? { enabled: false, minimumPercent: 80, minimumRank: null, requiresPromotionEligibility: false };
      for (const [enrollmentId, summary] of summaries) {
        const honourRoll = honourPolicy.enabled && summary.overallPercent !== null && summary.overallPercent >= honourPolicy.minimumPercent && (honourPolicy.minimumRank === null || (summary.rank !== null && summary.rank <= honourPolicy.minimumRank)) && (!honourPolicy.requiresPromotionEligibility || summary.promotionEligible);
        const matchedComments = commentBank.filter((comment) => summary.overallPercent !== null && summary.overallPercent >= comment.minimumPercent && summary.overallPercent <= comment.maximumPercent);
        const comments = { en: matchedComments.find((comment) => comment.language === "en")?.text ?? null, fr: matchedComments.find((comment) => comment.language === "fr")?.text ?? null };
        summaries.set(enrollmentId, { ...summary, honourRoll, comments });
      }
      for (const [enrollmentId, summary] of summaries) if (summary.overallPercent === null) summaries.set(enrollmentId, { ...summary, rank: null });
      const numericScores = [...summaries.values()].map((summary) => summary.overallPercent).filter((score): score is number => score !== null).sort((left, right) => left - right);
      const middle = Math.floor(numericScores.length / 2);
      const median = numericScores.length === 0 ? null : numericScores.length % 2 ? numericScores[middle]! : (numericScores[middle - 1]! + numericScores[middle]!) / 2;
      const subjectStatistics = [...new Set(assessments.map((item) => item.offering.subject.code))].map((code) => {
        const subjectScores = [...summaries.values()].flatMap((summary) => summary.subjects.filter((subject) => subject.code === code).map((subject) => subject.averagePercent));
        const subjectName = assessments.find((item) => item.offering.subject.code === code)!.offering.subject.name;
        return { code, name: subjectName, assessedLearners: subjectScores.length, meanPercent: subjectScores.length ? Number((subjectScores.reduce((sum, score) => sum + score, 0) / subjectScores.length).toFixed(2)) : null, highestPercent: subjectScores.length ? Math.max(...subjectScores) : null, lowestPercent: subjectScores.length ? Math.min(...subjectScores) : null };
      });
      const classStatistics = { learnerCount: enrollments.length, assessedLearnerCount: numericScores.length, meanPercent: numericScores.length ? Number((numericScores.reduce((sum, score) => sum + score, 0) / numericScores.length).toFixed(2)) : null, medianPercent: median === null ? null : Number(median.toFixed(2)), highestPercent: numericScores.length ? numericScores.at(-1)! : null, lowestPercent: numericScores.length ? numericScores[0]! : null, passedCount: [...summaries.values()].filter((summary) => summary.overallPercent !== null && summary.overallPercent >= (policyConfig?.passingPercent ?? 50)).length, promotionEligibleCount: [...summaries.values()].filter((summary) => summary.promotionEligible).length, gradeDistribution: gradeBands.map((band) => ({ grade: band.label, count: [...summaries.values()].filter((summary) => summary.overallGrade === band.label).length })), subjects: subjectStatistics };
      const payload = {
        resultRunId: run.id, version: run.version + 1, approvedAt: new Date().toISOString(),
        gradingPolicy: gradingPolicy ? { id: gradingPolicy.id, version: gradingPolicy.version, assessmentMode: gradingPolicy.assessmentMode, config: gradingPolicy.config } : null,
        academicComments: commentBank.map((comment) => ({ code: comment.code, language: comment.language, minimumPercent: comment.minimumPercent, maximumPercent: comment.maximumPercent, text: comment.text })),
        periodId: run.periodId, classId: run.classId, classStatistics,
        assessments: assessments.map((item) => ({ id: item.id, name: item.name, maxMark: Number(item.maxMark), weight: Number(item.weight), subject: item.offering.subject, coefficient: Number(item.offering.coefficient) })),
        learners: enrollments.map((enrollment) => ({ enrollmentId: enrollment.id, studentId: enrollment.studentId, matricule: enrollment.student.matricule, fullName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, summary: summaries.get(enrollment.id), marks: marks.filter((mark) => mark.enrollmentId === enrollment.id).map((mark) => ({ assessmentId: mark.assessmentId, score: mark.score === null ? null : Number(mark.score), competencyCode: mark.competencyCode, status: mark.status, sourceVersion: mark.version })) })),
      };
      const updated = await tx.resultRun.updateMany({ where: { id: run.id, tenantId, version: run.version, status: run.status }, data: { status: "APPROVED", approvedAt: new Date(), approvedBy: actorId, version: { increment: 1 } } });
      if (updated.count !== 1) throw new ConflictException({ code: "RESULT_CHANGED" });
      await tx.resultSnapshot.create({ data: { tenantId, sectionId, resultRunId: run.id, version: run.version + 1, createdBy: actorId, payload } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "RESULT_APPROVED", targetType: "ResultRun", targetId: run.id, requestId, metadata: { version: run.version + 1, learnerCount: enrollments.length, assessmentCount: assessments.length } } });
      return { data: { id: run.id, status: "APPROVED", version: run.version + 1, snapshotVersion: run.version + 1 } };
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
    return section.id;
  }
}
