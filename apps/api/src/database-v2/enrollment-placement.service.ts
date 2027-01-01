import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { V2PrismaService } from "./v2-prisma.service.js";

export type MoveEnrollmentInput = {
  schoolId: string;
  enrollmentId: string;
  classroomId: string;
  actorId: string;
  requestId: string;
  reason?: string;
  effectiveAt?: Date;
};

@Injectable()
export class EnrollmentPlacementService {
  constructor(private readonly prisma: V2PrismaService) {}

  async move(input: MoveEnrollmentInput) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const enrollment = await tx.enrollment.findFirst({
        where: { id: input.enrollmentId, schoolId: input.schoolId },
        select: { id: true, academicYearId: true, classroomId: true, status: true, version: true },
      });
      if (!enrollment) throw new NotFoundException("Enrollment was not found in this school.");
      if (enrollment.status !== "ACTIVE") throw new ConflictException("Only an active enrollment can change classroom.");

      const classroom = await tx.classroom.findFirst({
        where: { id: input.classroomId, schoolId: input.schoolId, academicYearId: enrollment.academicYearId, active: true },
        select: { id: true },
      });
      if (!classroom) throw new ConflictException("The target classroom must be active in the enrollment's school and academic year.");
      if (enrollment.classroomId === classroom.id) return { enrollmentId: enrollment.id, classroomId: classroom.id, version: enrollment.version, changed: false };

      const effectiveAt = input.effectiveAt ?? new Date();
      const priorPlacement = await tx.enrollmentPlacement.findFirst({
        where: { schoolId: input.schoolId, enrollmentId: enrollment.id, effectiveTo: null },
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, classroomId: true, effectiveFrom: true },
      });
      if (!priorPlacement) throw new ConflictException({ code: "ACTIVE_PLACEMENT_NOT_FOUND" });
      if (priorPlacement.classroomId !== enrollment.classroomId) throw new ConflictException({ code: "ACTIVE_PLACEMENT_MISMATCH" });
      if (effectiveAt <= priorPlacement.effectiveFrom) throw new ConflictException({ code: "PLACEMENT_DATE_NOT_LATER" });

      await tx.enrollmentPlacement.update({
        where: { id: priorPlacement.id },
        data: { effectiveTo: effectiveAt },
      });
      const newPlacement = await tx.enrollmentPlacement.create({
        data: {
          schoolId: input.schoolId,
          enrollmentId: enrollment.id,
          academicYearId: enrollment.academicYearId,
          classroomId: classroom.id,
          placedById: input.actorId,
          effectiveFrom: effectiveAt,
          reason: input.reason ?? null,
        },
        select: { id: true },
      });

      const updated = await tx.enrollment.update({
        where: { id: enrollment.id },
        data: { classroomId: classroom.id, version: { increment: 1 } },
        select: { id: true, classroomId: true, version: true },
      });
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: "ENROLLMENT_CLASSROOM_CHANGED",
          targetType: "Enrollment",
          targetId: enrollment.id,
          reason: input.reason ?? null,
          requestId: input.requestId,
          metadata: {
            fromClassroomId: enrollment.classroomId,
            toClassroomId: classroom.id,
            academicYearId: enrollment.academicYearId,
            previousPlacementId: priorPlacement.id,
            placementId: newPlacement.id,
          },
        },
      });

      return { enrollmentId: updated.id, classroomId: updated.classroomId, version: updated.version, changed: true };
    });
  }
}
