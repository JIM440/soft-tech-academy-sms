import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

type PreviewInput = { sectionId: string; classId: string; academicYearId: string; destinationAcademicYearId: string };
type CouncilDecision = { enrollmentId: string; action: "PROMOTE" | "REPEAT" | "TRANSFER" | "GRADUATE"; targetSectionId?: string | undefined; targetClassId?: string | undefined; targetAcademicYearId?: string | undefined; note: string };
type CommitInput = PreviewInput & { sourceSnapshotVersion: number; decisions: CouncilDecision[] };

@Injectable()
export class ClassCouncilService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async preview(tenantId: string, input: PreviewInput) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [schoolClass, sourceYear, destinationYear] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: input.classId, tenantId, sectionId: input.sectionId, active: true }, select: { id: true, name: true, position: true, sectionId: true } }),
        tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId, sectionId: input.sectionId }, select: { id: true, name: true, endsOn: true } }),
        tx.academicYear.findFirst({ where: { id: input.destinationAcademicYearId, tenantId, sectionId: input.sectionId }, select: { id: true, name: true, startsOn: true } }),
      ]);
      if (!schoolClass || !sourceYear || !destinationYear) throw new NotFoundException({ code: "COUNCIL_CONTEXT_NOT_FOUND" });
      if (sourceYear.id === destinationYear.id || sourceYear.endsOn >= destinationYear.startsOn) throw new ConflictException({ code: "INVALID_ROLLOVER_YEAR", message: "Choose a later academic year in the same section." });
      const runs = await tx.resultRun.findMany({ where: { tenantId, sectionId: input.sectionId, classId: schoolClass.id, status: { in: ["APPROVED", "PUBLISHED"] }, period: { academicYearId: sourceYear.id } }, select: { id: true, status: true, period: { select: { name: true, kind: true } }, snapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, sectionId: true, payload: true } } }, orderBy: { approvedAt: "desc" } });
      const approvedRun = runs.find((item) => item.snapshots[0]?.sectionId === input.sectionId);
      const snapshot = approvedRun?.snapshots[0];
      if (!approvedRun || !snapshot) throw new ConflictException({ code: "APPROVED_RESULT_REQUIRED", message: "Approve a result run for this class and source year before starting council review." });
      const payload = snapshot.payload as { learners?: { enrollmentId: string; studentId: string; matricule: string; fullName: string; summary?: { overallPercent: number | null; overallGrade: string | null; promotionEligible: boolean; rank?: number | null } }[] };
      const enrollments = await tx.enrollment.findMany({ where: { tenantId, sectionId: input.sectionId, classId: schoolClass.id, academicYearId: sourceYear.id, status: "ACTIVE", student: { lifecycleStatus: "ACTIVE" } }, select: { id: true, studentId: true, student: { select: { matricule: true, givenName: true, familyName: true } } }, orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }] });
      const byEnrollment = new Map((payload.learners ?? []).map((learner) => [learner.enrollmentId, learner]));
      const nextClass = await tx.schoolClass.findFirst({ where: { tenantId, sectionId: input.sectionId, active: true, position: { gt: schoolClass.position } }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } });
      const rows = enrollments.map((enrollment) => {
        const result = byEnrollment.get(enrollment.id);
        const eligible = result?.summary?.promotionEligible ?? false;
        const suggestedAction = eligible ? nextClass ? "PROMOTE" : "GRADUATE" : "REPEAT";
        return { enrollmentId: enrollment.id, studentId: enrollment.studentId, matricule: enrollment.student.matricule, fullName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, overallPercent: result?.summary?.overallPercent ?? null, overallGrade: result?.summary?.overallGrade ?? null, rank: result?.summary?.rank ?? null, promotionEligible: eligible, suggestedAction, suggestedClassId: suggestedAction === "PROMOTE" ? nextClass?.id ?? null : schoolClass.id, suggestedClassName: suggestedAction === "PROMOTE" ? nextClass?.name ?? null : schoolClass.name, requiresCouncilNote: true };
      });
      return { data: { sectionId: input.sectionId, classId: schoolClass.id, className: schoolClass.name, sourceAcademicYearId: sourceYear.id, sourceAcademicYear: sourceYear.name, destinationAcademicYearId: destinationYear.id, destinationAcademicYear: destinationYear.name, resultRunId: approvedRun.id, resultStatus: approvedRun.status, resultPeriod: approvedRun.period.name, sourceSnapshotVersion: snapshot.version, rows } };
    });
  }

  async list(tenantId: string) {
    const data = await this.prisma.withTenant(tenantId, (tx) => tx.classCouncilSession.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, sectionId: true, sourceSnapshotVersion: true, createdAt: true, sourceClass: { select: { name: true } }, sourceAcademicYear: { select: { name: true } }, destinationAcademicYear: { select: { name: true } }, _count: { select: { decisions: true } } } }));
    return { data };
  }

  async commit(tenantId: string, actorId: string, requestId: string, input: CommitInput) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const [schoolClass, sourceYear, destinationYear] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: input.classId, tenantId, sectionId: input.sectionId, active: true }, select: { id: true, position: true } }),
        tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId, sectionId: input.sectionId }, select: { id: true, endsOn: true } }),
        tx.academicYear.findFirst({ where: { id: input.destinationAcademicYearId, tenantId, sectionId: input.sectionId }, select: { id: true, startsOn: true } }),
      ]);
      if (!schoolClass || !sourceYear || !destinationYear || sourceYear.id === destinationYear.id || sourceYear.endsOn >= destinationYear.startsOn) throw new ConflictException({ code: "COUNCIL_CONTEXT_CHANGED" });
      const runs = await tx.resultRun.findMany({ where: { tenantId, sectionId: input.sectionId, classId: input.classId, status: { in: ["APPROVED", "PUBLISHED"] }, period: { academicYearId: sourceYear.id } }, select: { id: true, snapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, sectionId: true } } }, orderBy: { approvedAt: "desc" } });
      const approvedRun = runs.find((item) => item.snapshots[0]?.sectionId === input.sectionId);
      if (!approvedRun || approvedRun.snapshots[0]?.version !== input.sourceSnapshotVersion) throw new ConflictException({ code: "COUNCIL_PREVIEW_STALE", message: "The approved result changed after this preview. Refresh the preview before committing." });
      const currentEnrollments = await tx.enrollment.findMany({ where: { tenantId, sectionId: input.sectionId, classId: input.classId, academicYearId: sourceYear.id, status: "ACTIVE", student: { lifecycleStatus: "ACTIVE" } }, select: { id: true, studentId: true } });
      if (currentEnrollments.length !== input.decisions.length || currentEnrollments.some((enrollment) => !input.decisions.some((decision) => decision.enrollmentId === enrollment.id))) throw new ConflictException({ code: "COUNCIL_ROSTER_CHANGED", message: "The active class roster changed after preview. Refresh and review it again." });
      const session = await tx.classCouncilSession.create({ data: { tenantId, sectionId: input.sectionId, sourceClassId: input.classId, sourceAcademicYearId: sourceYear.id, destinationAcademicYearId: destinationYear.id, resultRunId: approvedRun.id, sourceSnapshotVersion: input.sourceSnapshotVersion, createdBy: actorId } });
      const enrollmentById = new Map(currentEnrollments.map((enrollment) => [enrollment.id, enrollment]));
      const result: { studentId: string; action: string; targetEnrollmentId: string | null }[] = [];
      for (const decision of input.decisions) {
        const enrollment = enrollmentById.get(decision.enrollmentId)!;
        let destination: { sectionId: string; classId: string; academicYearId: string } | null = null;
        if (decision.action === "PROMOTE" || decision.action === "REPEAT") {
          const expectedClassId = decision.targetClassId ?? (decision.action === "REPEAT" ? input.classId : "");
          if (decision.targetSectionId !== input.sectionId || decision.targetAcademicYearId !== destinationYear.id || !expectedClassId) throw new BadRequestException({ code: "COUNCIL_DESTINATION_REQUIRED", message: "Promotion and repeat decisions must target a class and year in the source section." });
          const targetClass = await tx.schoolClass.findFirst({ where: { id: expectedClassId, tenantId, sectionId: input.sectionId, active: true }, select: { id: true, position: true } });
          if (!targetClass || (decision.action === "PROMOTE" ? targetClass.position <= schoolClass.position : targetClass.id !== schoolClass.id)) throw new ConflictException({ code: "COUNCIL_CLASS_DESTINATION_INVALID" });
          destination = { sectionId: input.sectionId, classId: targetClass.id, academicYearId: destinationYear.id };
        } else if (decision.action === "TRANSFER") {
          if (!decision.targetSectionId || !decision.targetClassId || !decision.targetAcademicYearId) throw new BadRequestException({ code: "TRANSFER_DESTINATION_REQUIRED" });
          if (decision.targetSectionId === input.sectionId && decision.targetAcademicYearId === sourceYear.id) throw new ConflictException({ code: "SAME_YEAR_TRANSFER_UNSUPPORTED", message: "A transfer must move to another section or academic year so enrollment history remains distinct." });
          const [targetClass, targetYear] = await Promise.all([
            tx.schoolClass.findFirst({ where: { id: decision.targetClassId, tenantId, sectionId: decision.targetSectionId, active: true }, select: { id: true, sectionId: true } }),
            tx.academicYear.findFirst({ where: { id: decision.targetAcademicYearId, tenantId, sectionId: decision.targetSectionId }, select: { id: true, sectionId: true } }),
          ]);
          if (!targetClass || !targetYear || targetClass.sectionId !== targetYear.sectionId) throw new ConflictException({ code: "TRANSFER_DESTINATION_INVALID" });
          destination = { sectionId: decision.targetSectionId, classId: targetClass.id, academicYearId: targetYear.id };
        } else if (decision.targetSectionId || decision.targetClassId || decision.targetAcademicYearId) throw new BadRequestException({ code: "UNEXPECTED_COUNCIL_DESTINATION" });
        const record = await tx.classCouncilDecision.create({ data: { tenantId, sessionId: session.id, sectionId: input.sectionId, studentId: enrollment.studentId, sourceEnrollmentId: enrollment.id, action: decision.action, ...(destination ? { targetSectionId: destination.sectionId, targetClassId: destination.classId, targetAcademicYearId: destination.academicYearId } : {}), note: decision.note, decidedBy: actorId }, select: { id: true } });
        let targetEnrollmentId: string | null = null;
        if (decision.action === "GRADUATE") {
          await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
          await tx.student.update({ where: { id: enrollment.studentId }, data: { lifecycleStatus: "GRADUATED" } });
        } else if (destination) {
          const duplicate = await tx.enrollment.findFirst({ where: { tenantId, studentId: enrollment.studentId, sectionId: destination.sectionId, academicYearId: destination.academicYearId }, select: { id: true } });
          if (duplicate) throw new ConflictException({ code: "DESTINATION_ENROLLMENT_EXISTS", message: "A learner already has enrollment history in the chosen destination section and year." });
          await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
          const next = await tx.enrollment.create({ data: { tenantId, sectionId: destination.sectionId, classId: destination.classId, academicYearId: destination.academicYearId, studentId: enrollment.studentId }, select: { id: true } });
          targetEnrollmentId = next.id;
        }
        result.push({ studentId: enrollment.studentId, action: decision.action, targetEnrollmentId });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "CLASS_COUNCIL_DECISION_RECORDED", targetType: "ClassCouncilDecision", targetId: record.id, requestId, reason: decision.note, metadata: { sessionId: session.id, sourceSnapshotVersion: input.sourceSnapshotVersion, action: decision.action, ...(destination ?? {}) } } });
      }
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "CLASS_COUNCIL_SESSION_COMMITTED", targetType: "ClassCouncilSession", targetId: session.id, requestId, metadata: { sourceClassId: input.classId, sourceAcademicYearId: sourceYear.id, destinationAcademicYearId: destinationYear.id, sourceSnapshotVersion: input.sourceSnapshotVersion, decisionCount: result.length } } });
      return { data: { sessionId: session.id, sourceSnapshotVersion: session.sourceSnapshotVersion, decisionCount: result.length, decisions: result } };
    });
  }
}
