import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Post, Req, UseGuards, Body } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "../../../prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";

const previewSchema = z.object({ sectionId: z.string().uuid(), classId: z.string().uuid(), academicYearId: z.string().uuid(), destinationAcademicYearId: z.string().uuid() });
const decisionSchema = z.object({ enrollmentId: z.string().uuid(), action: z.enum(["PROMOTE", "REPEAT", "TRANSFER", "GRADUATE"]), targetSectionId: z.string().uuid().optional(), targetClassId: z.string().uuid().optional(), targetAcademicYearId: z.string().uuid().optional(), note: z.string().trim().min(3).max(500) });
const commitSchema = previewSchema.extend({ sourceSnapshotVersion: z.number().int().positive(), decisions: z.array(decisionSchema).min(1).max(500) });
const managers = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-class-council")
@Controller("v1/academic/councils")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ClassCouncilController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post("preview")
  @ApiOperation({ summary: "Preview promotion and year rollover choices from the latest approved class snapshot" })
  async preview(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = previewSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_COUNCIL_PREVIEW", issues: parsed.error.issues });
    const input = parsed.data;
    return this.prisma.withTenant(actor.tenantId, async (tx) => {
      const [schoolClass, sourceYear, destinationYear] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: input.classId, tenantId: actor.tenantId, sectionId: input.sectionId, active: true }, select: { id: true, name: true, position: true, sectionId: true } }),
        tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId: actor.tenantId, sectionId: input.sectionId }, select: { id: true, name: true, endsOn: true } }),
        tx.academicYear.findFirst({ where: { id: input.destinationAcademicYearId, tenantId: actor.tenantId, sectionId: input.sectionId }, select: { id: true, name: true, startsOn: true } }),
      ]);
      if (!schoolClass || !sourceYear || !destinationYear) throw new NotFoundException({ code: "COUNCIL_CONTEXT_NOT_FOUND" });
      if (sourceYear.id === destinationYear.id || sourceYear.endsOn >= destinationYear.startsOn) throw new ConflictException({ code: "INVALID_ROLLOVER_YEAR", message: "Choose a later academic year in the same section." });
      const runs = await tx.resultRun.findMany({ where: { tenantId: actor.tenantId, sectionId: input.sectionId, classId: schoolClass.id, status: { in: ["APPROVED", "PUBLISHED"] }, period: { academicYearId: sourceYear.id } }, select: { id: true, status: true, period: { select: { name: true, kind: true } }, snapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, sectionId: true, payload: true } } }, orderBy: { approvedAt: "desc" } });
      const approvedRun = runs.find((item) => item.snapshots[0]?.sectionId === input.sectionId);
      const snapshot = approvedRun?.snapshots[0];
      if (!approvedRun || !snapshot) throw new ConflictException({ code: "APPROVED_RESULT_REQUIRED", message: "Approve a result run for this class and source year before starting council review." });
      const payload = snapshot.payload as { learners?: { enrollmentId: string; studentId: string; matricule: string; fullName: string; summary?: { overallPercent: number | null; overallGrade: string | null; promotionEligible: boolean; rank?: number | null } }[] };
      const enrollments = await tx.enrollment.findMany({ where: { tenantId: actor.tenantId, sectionId: input.sectionId, classId: schoolClass.id, academicYearId: sourceYear.id, status: "ACTIVE", student: { lifecycleStatus: "ACTIVE" } }, select: { id: true, studentId: true, student: { select: { matricule: true, givenName: true, familyName: true } } }, orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }] });
      const byEnrollment = new Map((payload.learners ?? []).map((learner) => [learner.enrollmentId, learner]));
      const nextClass = await tx.schoolClass.findFirst({ where: { tenantId: actor.tenantId, sectionId: input.sectionId, active: true, position: { gt: schoolClass.position } }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true } });
      const rows = enrollments.map((enrollment) => {
        const result = byEnrollment.get(enrollment.id);
        const eligible = result?.summary?.promotionEligible ?? false;
        const suggestedAction = eligible ? nextClass ? "PROMOTE" : "GRADUATE" : "REPEAT";
        return { enrollmentId: enrollment.id, studentId: enrollment.studentId, matricule: enrollment.student.matricule, fullName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, overallPercent: result?.summary?.overallPercent ?? null, overallGrade: result?.summary?.overallGrade ?? null, rank: result?.summary?.rank ?? null, promotionEligible: eligible, suggestedAction, suggestedClassId: suggestedAction === "PROMOTE" ? nextClass?.id ?? null : schoolClass.id, suggestedClassName: suggestedAction === "PROMOTE" ? nextClass?.name ?? null : schoolClass.name, requiresCouncilNote: true };
      });
      return { data: { sectionId: input.sectionId, classId: schoolClass.id, className: schoolClass.name, sourceAcademicYearId: sourceYear.id, sourceAcademicYear: sourceYear.name, destinationAcademicYearId: destinationYear.id, destinationAcademicYear: destinationYear.name, resultRunId: approvedRun.id, resultStatus: approvedRun.status, resultPeriod: approvedRun.period.name, sourceSnapshotVersion: snapshot.version, rows } };
    });
  }

  @Post()
  @ApiOperation({ summary: "Commit audited class-council decisions and create next-year enrollment history" })
  async commit(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = commitSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_COUNCIL_DECISIONS", issues: parsed.error.issues });
    const input = parsed.data;
    if (new Set(input.decisions.map((decision) => decision.enrollmentId)).size !== input.decisions.length) throw new BadRequestException({ code: "DUPLICATE_COUNCIL_DECISION" });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const [schoolClass, sourceYear, destinationYear] = await Promise.all([
        tx.schoolClass.findFirst({ where: { id: input.classId, tenantId: actor.tenantId, sectionId: input.sectionId, active: true }, select: { id: true, position: true } }),
        tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId: actor.tenantId, sectionId: input.sectionId }, select: { id: true, endsOn: true } }),
        tx.academicYear.findFirst({ where: { id: input.destinationAcademicYearId, tenantId: actor.tenantId, sectionId: input.sectionId }, select: { id: true, startsOn: true } }),
      ]);
      if (!schoolClass || !sourceYear || !destinationYear || sourceYear.id === destinationYear.id || sourceYear.endsOn >= destinationYear.startsOn) throw new ConflictException({ code: "COUNCIL_CONTEXT_CHANGED" });
      const run = await tx.resultRun.findMany({ where: { tenantId: actor.tenantId, sectionId: input.sectionId, classId: input.classId, status: { in: ["APPROVED", "PUBLISHED"] }, period: { academicYearId: sourceYear.id } }, select: { id: true, snapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, sectionId: true } } }, orderBy: { approvedAt: "desc" } });
      const approvedRun = run.find((item) => item.snapshots[0]?.sectionId === input.sectionId);
      if (!approvedRun || approvedRun.snapshots[0]?.version !== input.sourceSnapshotVersion) throw new ConflictException({ code: "COUNCIL_PREVIEW_STALE", message: "The approved result changed after this preview. Refresh the preview before committing." });
      const currentEnrollments = await tx.enrollment.findMany({ where: { tenantId: actor.tenantId, sectionId: input.sectionId, classId: input.classId, academicYearId: sourceYear.id, status: "ACTIVE", student: { lifecycleStatus: "ACTIVE" } }, select: { id: true, studentId: true } });
      if (currentEnrollments.length !== input.decisions.length || currentEnrollments.some((enrollment) => !input.decisions.some((decision) => decision.enrollmentId === enrollment.id))) throw new ConflictException({ code: "COUNCIL_ROSTER_CHANGED", message: "The active class roster changed after preview. Refresh and review it again." });
      const session = await tx.classCouncilSession.create({ data: { tenantId: actor.tenantId, sectionId: input.sectionId, sourceClassId: input.classId, sourceAcademicYearId: sourceYear.id, destinationAcademicYearId: destinationYear.id, resultRunId: approvedRun.id, sourceSnapshotVersion: input.sourceSnapshotVersion, createdBy: actor.memberId } });
      const enrollmentById = new Map(currentEnrollments.map((enrollment) => [enrollment.id, enrollment]));
      const result: { studentId: string; action: string; targetEnrollmentId: string | null }[] = [];
      for (const decision of input.decisions) {
        const enrollment = enrollmentById.get(decision.enrollmentId)!;
        let destination: { sectionId: string; classId: string; academicYearId: string } | null = null;
        if (decision.action === "PROMOTE" || decision.action === "REPEAT") {
          const expectedClassId = decision.targetClassId ?? (decision.action === "REPEAT" ? input.classId : "");
          if (decision.targetSectionId !== input.sectionId || decision.targetAcademicYearId !== destinationYear.id || !expectedClassId) throw new BadRequestException({ code: "COUNCIL_DESTINATION_REQUIRED", message: "Promotion and repeat decisions must target a class and year in the source section." });
          const targetClass = await tx.schoolClass.findFirst({ where: { id: expectedClassId, tenantId: actor.tenantId, sectionId: input.sectionId, active: true }, select: { id: true, position: true } });
          if (!targetClass || (decision.action === "PROMOTE" ? targetClass.position <= schoolClass.position : targetClass.id !== schoolClass.id)) throw new ConflictException({ code: "COUNCIL_CLASS_DESTINATION_INVALID" });
          destination = { sectionId: input.sectionId, classId: targetClass.id, academicYearId: destinationYear.id };
        } else if (decision.action === "TRANSFER") {
          if (!decision.targetSectionId || !decision.targetClassId || !decision.targetAcademicYearId) throw new BadRequestException({ code: "TRANSFER_DESTINATION_REQUIRED" });
          if (decision.targetSectionId === input.sectionId && decision.targetAcademicYearId === sourceYear.id) throw new ConflictException({ code: "SAME_YEAR_TRANSFER_UNSUPPORTED", message: "A transfer must move to another section or academic year so enrollment history remains distinct." });
          const [targetClass, targetYear] = await Promise.all([
            tx.schoolClass.findFirst({ where: { id: decision.targetClassId, tenantId: actor.tenantId, sectionId: decision.targetSectionId, active: true }, select: { id: true, sectionId: true } }),
            tx.academicYear.findFirst({ where: { id: decision.targetAcademicYearId, tenantId: actor.tenantId, sectionId: decision.targetSectionId }, select: { id: true, sectionId: true } }),
          ]);
          if (!targetClass || !targetYear || targetClass.sectionId !== targetYear.sectionId) throw new ConflictException({ code: "TRANSFER_DESTINATION_INVALID" });
          destination = { sectionId: decision.targetSectionId, classId: targetClass.id, academicYearId: targetYear.id };
        } else if (decision.targetSectionId || decision.targetClassId || decision.targetAcademicYearId) throw new BadRequestException({ code: "UNEXPECTED_COUNCIL_DESTINATION" });
        const record = await tx.classCouncilDecision.create({ data: { tenantId: actor.tenantId, sessionId: session.id, sectionId: input.sectionId, studentId: enrollment.studentId, sourceEnrollmentId: enrollment.id, action: decision.action, ...(destination ? { targetSectionId: destination.sectionId, targetClassId: destination.classId, targetAcademicYearId: destination.academicYearId } : {}), note: decision.note, decidedBy: actor.memberId }, select: { id: true } });
        let targetEnrollmentId: string | null = null;
        if (decision.action === "GRADUATE") {
          await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
          await tx.student.update({ where: { id: enrollment.studentId }, data: { lifecycleStatus: "GRADUATED" } });
        } else if (destination) {
          const duplicate = await tx.enrollment.findFirst({ where: { tenantId: actor.tenantId, studentId: enrollment.studentId, sectionId: destination.sectionId, academicYearId: destination.academicYearId }, select: { id: true } });
          if (duplicate) throw new ConflictException({ code: "DESTINATION_ENROLLMENT_EXISTS", message: "A learner already has enrollment history in the chosen destination section and year." });
          await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
          const next = await tx.enrollment.create({ data: { tenantId: actor.tenantId, sectionId: destination.sectionId, classId: destination.classId, academicYearId: destination.academicYearId, studentId: enrollment.studentId }, select: { id: true } });
          targetEnrollmentId = next.id;
        }
        result.push({ studentId: enrollment.studentId, action: decision.action, targetEnrollmentId });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "CLASS_COUNCIL_DECISION_RECORDED", targetType: "ClassCouncilDecision", targetId: record.id, requestId: request.headers["x-request-id"] ?? "not-provided", reason: decision.note, metadata: { sessionId: session.id, sourceSnapshotVersion: input.sourceSnapshotVersion, action: decision.action, ...(destination ?? {}) } } });
      }
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "CLASS_COUNCIL_SESSION_COMMITTED", targetType: "ClassCouncilSession", targetId: session.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sourceClassId: input.classId, sourceAcademicYearId: sourceYear.id, destinationAcademicYearId: destinationYear.id, sourceSnapshotVersion: input.sourceSnapshotVersion, decisionCount: result.length } } });
      return { data: { sessionId: session.id, sourceSnapshotVersion: session.sourceSnapshotVersion, decisionCount: result.length, decisions: result } };
    });
  }

  @Get()
  @ApiOperation({ summary: "List recent class-council sessions for the authenticated school" })
  async list(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const data = await this.prisma.withTenant(actor.tenantId, (tx) => tx.classCouncilSession.findMany({ where: { tenantId: actor.tenantId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, sectionId: true, sourceSnapshotVersion: true, createdAt: true, sourceClass: { select: { name: true } }, sourceAcademicYear: { select: { name: true } }, destinationAcademicYear: { select: { name: true } }, _count: { select: { decisions: true } } } }));
    return { data };
  }
}
