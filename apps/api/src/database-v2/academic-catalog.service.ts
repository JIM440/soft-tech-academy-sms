import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "../generated/prisma-v2/client.js";
import { V2PrismaService } from "./v2-prisma.service.js";

export type V2StudentListInput = {
  page: number;
  pageSize: number;
  query?: string;
  sectionId?: string;
  classroomId?: string;
  academicYearId?: string;
  teacherId?: string;
  includeCustomFields: boolean;
  includeGuardianContact?: boolean;
};

export type V2CreateStudentInput = {
  schoolId: string;
  actorId: string;
  requestId: string;
  givenName: string;
  familyName: string;
  gender?: string;
  guardianName?: string | null;
  guardianRelationship?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  customFields?: Record<string, unknown>;
  matricule?: string;
  sectionId: string;
  classroomId: string;
  academicYearId: string;
};

export type V2StudentImportRow = {
  givenName: string;
  familyName: string;
  gender?: string | null;
  guardianName?: string | null;
  guardianRelationship?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  customFields?: Record<string, unknown>;
  matricule: string;
  sectionId: string;
  classId: string;
  academicYearId: string;
};

const optionalContactText = (max: number) => z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  z.string().trim().max(max).nullable().optional(),
);

const studentImportRowSchema = z.object({
  givenName: z.string().trim().min(1).max(100),
  familyName: z.string().trim().min(1).max(100),
  gender: optionalContactText(20),
  guardianName: optionalContactText(160),
  guardianRelationship: optionalContactText(80),
  guardianPhone: optionalContactText(40),
  guardianEmail: z.preprocess(
    (value) => typeof value === "string" && value.trim() === "" ? null : value,
    z.string().trim().email().max(254).nullable().optional(),
  ),
  customFields: z.object({
    previousSchool: z.string().trim().max(100).optional(),
    birthDate: z.string().date().optional(),
    needsTransport: z.boolean().optional(),
  }).strict().optional(),
  matricule: z.string().trim().min(1).max(50),
  sectionId: z.string().uuid(),
  classId: z.string().uuid(),
  academicYearId: z.string().uuid(),
});

export type V2ClassroomInput = {
  schoolId: string;
  actorId: string;
  requestId: string;
  sectionId: string;
  academicYearId: string;
  name: string;
  level: string;
  position?: number;
  classTeacherId?: string | null;
};

export type V2SubjectInput = {
  schoolId: string;
  actorId: string;
  requestId: string;
  code: string;
  name: string;
};

export type V2ClassSubjectInput = {
  schoolId: string;
  actorId: string;
  requestId: string;
  academicYearId: string;
  classroomId: string;
  subjectId: string;
  teacherId?: string | null;
  coefficient: number;
};

@Injectable()
export class AcademicCatalogService {
  constructor(private readonly prisma: V2PrismaService) {}

  async createSection(input: {
    schoolId: string;
    actorId: string;
    requestId: string;
    name: string;
    educationLevel: "PRIMARY" | "SECONDARY";
    subsystem: "ANGLOPHONE" | "FRANCOPHONE";
    defaultDocumentLanguage: "en" | "fr";
  }) {
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const section = await tx.section.create({
          data: {
            schoolId: input.schoolId,
            name: input.name.trim(),
            educationLevel: input.educationLevel,
            subsystem: input.subsystem,
            defaultDocumentLanguage: input.defaultDocumentLanguage,
          },
          select: { id: true, name: true, educationLevel: true, subsystem: true, state: true, defaultDocumentLanguage: true, configurationReviewed: true },
        });
        await tx.school.update({ where: { id: input.schoolId }, data: { academicSetupReviewRequired: false } });
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "ACADEMIC_SECTION_CREATED",
            targetType: "Section",
            targetId: section.id,
            requestId: input.requestId,
            metadata: { educationLevel: section.educationLevel, subsystem: section.subsystem },
          },
        });
        return { data: section };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SECTION_NAME_ALREADY_USED" });
      throw error;
    }
  }

  async listSections(schoolId: string) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const [school, sections] = await Promise.all([
        tx.school.findUnique({ where: { id: schoolId }, select: { academicSetupReviewRequired: true } }),
        tx.section.findMany({
          where: { schoolId, state: "ACTIVE" },
          select: { id: true, name: true, educationLevel: true, subsystem: true, defaultDocumentLanguage: true, configurationReviewed: true },
          orderBy: { name: "asc" },
        }),
      ]);
      return { data: { academicSetupReviewRequired: school?.academicSetupReviewRequired ?? true, sections, pendingBackfill: [] } };
    });
  }

  async academicStructure(schoolId: string, sectionId: string) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const section = await tx.section.findFirst({ where: { id: sectionId, schoolId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      const [classes, academicYears, subjects, offerings, periods, teachers] = await Promise.all([
        tx.classroom.findMany({
          where: { schoolId, sectionId, active: true },
          select: { id: true, name: true, level: true, academicYearId: true, classTeacherId: true, classTeacher: { select: { fullName: true } } },
          orderBy: [{ academicYear: { startsOn: "desc" } }, { position: "asc" }, { name: "asc" }],
        }),
        tx.academicYear.findMany({ where: { schoolId }, select: { id: true, name: true, startsOn: true, endsOn: true }, orderBy: { startsOn: "desc" } }),
        tx.subject.findMany({ where: { schoolId, active: true }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
        tx.classSubject.findMany({
          where: { schoolId, active: true, classroom: { sectionId } },
          select: {
            id: true,
            academicYearId: true,
            classroomId: true,
            subjectId: true,
            teacherId: true,
            coefficient: true,
            teacher: { select: { fullName: true } },
            classroom: { select: { name: true } },
            subject: { select: { name: true } },
          },
          orderBy: [{ classroom: { position: "asc" } }, { subject: { name: "asc" } }],
        }),
        tx.period.findMany({
          where: { schoolId, sectionId },
          select: { id: true, name: true, kind: true, academicYearId: true, year: { select: { name: true, startsOn: true } } },
          orderBy: [{ year: { startsOn: "desc" } }, { position: "asc" }],
        }),
        tx.schoolUser.findMany({ where: { schoolId, role: "TEACHER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
      ]);
      const today = new Date();
      const todayUtcDate = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      return {
        data: {
          classes,
          academicYears: academicYears.map((year) => ({
            id: year.id,
            name: year.name,
            active: todayUtcDate >= year.startsOn.getTime() && todayUtcDate < year.endsOn.getTime(),
            startsOn: year.startsOn,
            endsOn: year.endsOn,
          })),
          subjects,
          offerings: offerings.map((item) => ({
            id: item.id,
            academicYearId: item.academicYearId,
            sectionId,
            classId: item.classroomId,
            subjectId: item.subjectId,
            teacherId: item.teacherId,
            coefficient: Number(item.coefficient),
            teacher: item.teacher,
            schoolClass: item.classroom,
            subject: item.subject,
          })),
          periods: periods.map(({ year, ...period }) => ({ ...period, academicYear: { name: year.name } })),
          assessments: [],
          teachers,
          gradingPolicies: [],
          academicComments: [],
        },
      };
    });
  }

  async reviewSectionConfiguration(schoolId: string, sectionId: string, actorId: string, requestId: string, note: string) {
    return this.prisma.withSchoolSerializable(schoolId, async (tx) => {
      const changed = await tx.section.updateMany({ where: { id: sectionId, schoolId, state: "ACTIVE" }, data: { configurationReviewed: true } });
      if (changed.count !== 1) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      await tx.auditEvent.create({
        data: {
          schoolId,
          actorId,
          action: "ACADEMIC_SECTION_CONFIGURATION_REVIEWED",
          targetType: "Section",
          targetId: sectionId,
          reason: note,
          requestId,
        },
      });
      return { data: { sectionId, configurationReviewed: true } };
    });
  }

  async listAcademicYears(schoolId: string) {
    return this.prisma.withSchool(schoolId, async (tx) => ({
      data: await tx.academicYear.findMany({
        where: { schoolId },
        select: { id: true, name: true, startsOn: true, endsOn: true },
        orderBy: { startsOn: "desc" },
      }),
    }));
  }

  async listSubjects(schoolId: string) {
    return this.prisma.withSchool(schoolId, async (tx) => ({
      data: await tx.subject.findMany({
        where: { schoolId, active: true },
        select: { id: true, code: true, name: true },
        orderBy: [{ name: "asc" }, { code: "asc" }],
      }),
    }));
  }

  async createAcademicYear(input: { schoolId: string; actorId: string; requestId: string; name: string; startsOn: string; endsOn: string }) {
    if (input.startsOn >= input.endsOn) throw new ConflictException({ code: "INVALID_ACADEMIC_YEAR_RANGE" });
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const year = await tx.academicYear.create({
          data: { schoolId: input.schoolId, name: input.name.trim(), startsOn: new Date(input.startsOn), endsOn: new Date(input.endsOn) },
        });
        await tx.auditEvent.create({
          data: { schoolId: input.schoolId, actorId: input.actorId, action: "ACADEMIC_YEAR_CREATED", targetType: "AcademicYear", targetId: year.id, requestId: input.requestId, metadata: { startsOn: input.startsOn, endsOn: input.endsOn } },
        });
        return { data: year };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2004") {
        throw new ConflictException({ code: "ACADEMIC_YEAR_OVERLAPS", message: "Academic years in a school cannot overlap." });
      }
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ConflictException({ code: "ACADEMIC_YEAR_NAME_ALREADY_USED" });
      }
      throw error;
    }
  }

  async createPeriod(input: {
    schoolId: string;
    actorId: string;
    requestId: string;
    sectionId: string;
    academicYearId: string;
    name: string;
    kind: "SEQUENCE" | "TERM" | "SEMESTER" | "ANNUAL" | "CUSTOM";
    position: number;
  }) {
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const [section, year] = await Promise.all([
          tx.section.findFirst({ where: { id: input.sectionId, schoolId: input.schoolId, state: "ACTIVE" }, select: { id: true } }),
          tx.academicYear.findFirst({ where: { id: input.academicYearId, schoolId: input.schoolId }, select: { id: true } }),
        ]);
        if (!section || !year) throw new ConflictException({ code: "PERIOD_SCOPE_INVALID" });
        const period = await tx.period.create({
          data: {
            schoolId: input.schoolId,
            sectionId: section.id,
            academicYearId: year.id,
            name: input.name.trim(),
            kind: input.kind,
            position: input.position,
          },
          select: { id: true, name: true, kind: true, academicYearId: true, sectionId: true },
        });
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "ACADEMIC_PERIOD_CREATED",
            targetType: "Period",
            targetId: period.id,
            requestId: input.requestId,
            metadata: { sectionId: section.id, academicYearId: year.id },
          },
        });
        return { data: period };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "ACADEMIC_PERIOD_NAME_ALREADY_USED" });
      throw error;
    }
  }

  async listClassrooms(schoolId: string, input: { sectionId?: string; academicYearId?: string; teacherId?: string }) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const where: Prisma.ClassroomWhereInput = {
        schoolId,
        active: true,
        ...(input.sectionId ? { sectionId: input.sectionId } : {}),
        ...(input.academicYearId ? { academicYearId: input.academicYearId } : {}),
        ...(input.teacherId ? { AND: [{ OR: [
          { classTeacherId: input.teacherId },
          { subjects: { some: { teacherId: input.teacherId, active: true } } },
        ] }] } : {}),
      };
      const classrooms = await tx.classroom.findMany({
        where,
        select: {
          id: true,
          name: true,
          level: true,
          position: true,
          classTeacher: { select: { fullName: true } },
          enrollments: { where: { status: "ACTIVE", ...(input.academicYearId ? { academicYearId: input.academicYearId } : {}) }, select: { id: true } },
          subjects: { where: { active: true, ...(input.teacherId ? { teacherId: input.teacherId } : {}) }, select: { subject: { select: { name: true } } } },
        },
        orderBy: [{ position: "asc" }, { name: "asc" }],
      });
      return classrooms.map((classroom) => ({
        id: classroom.id,
        name: classroom.name,
        level: classroom.level,
        classTeacher: classroom.classTeacher?.fullName ?? null,
        learnerCount: classroom.enrollments.length,
        subjects: [...new Set(classroom.subjects.map((assignment) => assignment.subject.name))],
      }));
    });
  }

  async listClassroomsPage(schoolId: string, input: { page: number; pageSize: number; query?: string; sectionId?: string; classroomId?: string; academicYearId?: string; teacherId?: string }) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const where: Prisma.ClassroomWhereInput = {
        schoolId,
        active: true,
        ...(input.sectionId ? { sectionId: input.sectionId } : {}),
        ...(input.classroomId ? { id: input.classroomId } : {}),
        ...(input.academicYearId ? { academicYearId: input.academicYearId } : {}),
        ...(input.query ? { OR: [
          { name: { contains: input.query, mode: "insensitive" } },
          { level: { contains: input.query, mode: "insensitive" } },
        ] } : {}),
        ...(input.teacherId ? { AND: [{ OR: [
          { classTeacherId: input.teacherId },
          { subjects: { some: { teacherId: input.teacherId, active: true } } },
        ] }] } : {}),
      };
      const [classrooms, total] = await Promise.all([
        tx.classroom.findMany({
          where,
          select: {
            id: true,
            name: true,
            level: true,
            classTeacher: { select: { fullName: true } },
            enrollments: { where: { schoolId, status: "ACTIVE" }, select: { id: true } },
            subjects: {
              where: { active: true, ...(input.teacherId ? { teacherId: input.teacherId } : {}) },
              select: { subject: { select: { name: true } } },
            },
          },
          orderBy: [{ position: "asc" }, { name: "asc" }],
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
        }),
        tx.classroom.count({ where }),
      ]);
      return {
        data: classrooms.map((classroom) => ({
          id: classroom.id,
          name: classroom.name,
          level: classroom.level,
          classTeacher: classroom.classTeacher?.fullName ?? null,
          learnerCount: classroom.enrollments.length,
          subjects: [...new Set(classroom.subjects.map((assignment) => assignment.subject.name))],
        })),
        pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) },
      };
    });
  }

  async createClassroom(input: V2ClassroomInput) {
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const [section, year] = await Promise.all([
          tx.section.findFirst({ where: { id: input.sectionId, schoolId: input.schoolId, state: "ACTIVE" }, select: { id: true } }),
          tx.academicYear.findFirst({ where: { id: input.academicYearId, schoolId: input.schoolId }, select: { id: true } }),
        ]);
        if (!section || !year) throw new ConflictException({ code: "CLASSROOM_SCOPE_INVALID" });
        if (input.classTeacherId) {
          const teacher = await tx.schoolUser.findFirst({ where: { id: input.classTeacherId, schoolId: input.schoolId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } });
          if (!teacher) throw new ConflictException({ code: "CLASS_TEACHER_INVALID" });
        }
        const classroom = await tx.classroom.create({
          data: { schoolId: input.schoolId, sectionId: section.id, academicYearId: year.id, name: input.name.trim(), level: input.level.trim(), position: input.position ?? 0, classTeacherId: input.classTeacherId ?? null },
        });
        await tx.auditEvent.create({
          data: { schoolId: input.schoolId, actorId: input.actorId, action: "CLASSROOM_CREATED", targetType: "Classroom", targetId: classroom.id, requestId: input.requestId, metadata: { sectionId: section.id, academicYearId: year.id } },
        });
        return { data: classroom };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "CLASS_NAME_ALREADY_USED" });
      throw error;
    }
  }

  async designateClassroomTeacher(input: { schoolId: string; actorId: string; requestId: string; classroomId: string; teacherId: string | null }) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const classroom = await tx.classroom.findFirst({ where: { id: input.classroomId, schoolId: input.schoolId, active: true }, select: { id: true, classTeacherId: true } });
      if (!classroom) throw new NotFoundException({ code: "CLASSROOM_NOT_FOUND" });
      const teacher = input.teacherId ? await tx.schoolUser.findFirst({ where: { id: input.teacherId, schoolId: input.schoolId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } }) : null;
      if (input.teacherId && !teacher) throw new ConflictException({ code: "CLASS_TEACHER_UNAVAILABLE" });
      await tx.classroom.update({ where: { id: classroom.id }, data: { classTeacherId: teacher?.id ?? null } });
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: "CLASS_TEACHER_DESIGNATED",
          targetType: "Classroom",
          targetId: classroom.id,
          requestId: input.requestId,
          metadata: { previousTeacherId: classroom.classTeacherId, teacherId: teacher?.id ?? null },
        },
      });
      return { data: { classroomId: classroom.id, teacherId: teacher?.id ?? null } };
    });
  }

  async createSubject(input: V2SubjectInput) {
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const subject = await tx.subject.create({ data: { schoolId: input.schoolId, code: input.code.trim().toUpperCase(), name: input.name.trim() } });
        await tx.auditEvent.create({ data: { schoolId: input.schoolId, actorId: input.actorId, action: "SUBJECT_CREATED", targetType: "Subject", targetId: subject.id, requestId: input.requestId } });
        return { data: subject };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SUBJECT_CODE_ALREADY_USED" });
      throw error;
    }
  }

  async listClassSubjects(schoolId: string, input: { classroomId: string; academicYearId: string }) {
    return this.prisma.withSchool(schoolId, async (tx) => ({
      data: await tx.classSubject.findMany({
        where: { schoolId, classroomId: input.classroomId, academicYearId: input.academicYearId, active: true },
        select: {
          id: true,
          coefficient: true,
          subject: { select: { id: true, code: true, name: true } },
          teacher: { select: { id: true, fullName: true } },
        },
        orderBy: { subject: { name: "asc" } },
      }),
    }));
  }

  async createClassSubject(input: V2ClassSubjectInput) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const [classroom, subject, teacher] = await Promise.all([
        tx.classroom.findFirst({ where: { id: input.classroomId, schoolId: input.schoolId, academicYearId: input.academicYearId, active: true }, select: { id: true } }),
        tx.subject.findFirst({ where: { id: input.subjectId, schoolId: input.schoolId, active: true }, select: { id: true } }),
        input.teacherId ? tx.schoolUser.findFirst({ where: { id: input.teacherId, schoolId: input.schoolId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } }) : Promise.resolve(null),
      ]);
      if (!classroom || !subject || (input.teacherId && !teacher)) throw new ConflictException({ code: "CLASS_SUBJECT_SCOPE_INVALID" });
      try {
        const assignment = await tx.classSubject.create({
          data: {
            schoolId: input.schoolId,
            academicYearId: input.academicYearId,
            classroomId: classroom.id,
            subjectId: subject.id,
            teacherId: teacher?.id ?? null,
            coefficient: input.coefficient,
          },
          select: { id: true, academicYearId: true, classroomId: true, subjectId: true, teacherId: true, coefficient: true },
        });
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "CLASS_SUBJECT_CREATED",
            targetType: "ClassSubject",
            targetId: assignment.id,
            requestId: input.requestId,
            metadata: { academicYearId: assignment.academicYearId, classroomId: classroom.id, subjectId: subject.id, teacherId: teacher?.id ?? null },
          },
        });
        return { data: assignment };
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "CLASS_SUBJECT_ALREADY_EXISTS" });
        throw error;
      }
    });
  }

  async assignClassSubjectTeacher(input: { schoolId: string; actorId: string; requestId: string; classSubjectId: string; teacherId: string | null }) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const assignment = await tx.classSubject.findFirst({ where: { id: input.classSubjectId, schoolId: input.schoolId, active: true }, select: { id: true, teacherId: true } });
      if (!assignment) throw new NotFoundException({ code: "CLASS_SUBJECT_NOT_FOUND" });
      const teacher = input.teacherId ? await tx.schoolUser.findFirst({ where: { id: input.teacherId, schoolId: input.schoolId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } }) : null;
      if (input.teacherId && !teacher) throw new ConflictException({ code: "TEACHER_UNAVAILABLE" });
      await tx.classSubject.update({ where: { id: assignment.id }, data: { teacherId: teacher?.id ?? null } });
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: "CLASS_SUBJECT_TEACHER_ASSIGNED",
          targetType: "ClassSubject",
          targetId: assignment.id,
          requestId: input.requestId,
          metadata: { previousTeacherId: assignment.teacherId, teacherId: teacher?.id ?? null },
        },
      });
      return { data: { classSubjectId: assignment.id, teacherId: teacher?.id ?? null } };
    });
  }

  async listStudents(schoolId: string, input: V2StudentListInput) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const classroomScope: Prisma.ClassroomWhereInput = {
        ...(input.sectionId ? { sectionId: input.sectionId } : {}),
        ...(input.classroomId ? { id: input.classroomId } : {}),
        ...(input.teacherId ? { OR: [
          { classTeacherId: input.teacherId },
          { subjects: { some: { teacherId: input.teacherId, active: true } } },
        ] } : {}),
      };
      const enrollmentScope: Prisma.EnrollmentWhereInput = {
        schoolId,
        status: "ACTIVE",
        ...(input.academicYearId ? { academicYearId: input.academicYearId } : {}),
        classroom: classroomScope,
      };
      const where: Prisma.StudentWhereInput = {
        schoolId,
        lifecycleStatus: "ACTIVE",
        ...(input.query ? { OR: [
          { matricule: { contains: input.query, mode: "insensitive" } },
          { givenName: { contains: input.query, mode: "insensitive" } },
          { familyName: { contains: input.query, mode: "insensitive" } },
        ] } : {}),
        enrollments: { some: enrollmentScope },
      };
      const [students, total] = await Promise.all([
        tx.student.findMany({
          where,
          select: {
            id: true,
            matricule: true,
            givenName: true,
            familyName: true,
            lifecycleStatus: true,
            ...(input.includeCustomFields ? { customFields: true } : {}),
            ...(input.includeGuardianContact ? {
              guardianName: true,
              guardianRelationship: true,
              guardianPhone: true,
              guardianEmail: true,
            } : {}),
            enrollments: {
              where: enrollmentScope,
              take: 1,
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                academicYearId: true,
                classroomId: true,
                classroom: { select: { id: true, name: true, sectionId: true } },
                year: { select: { name: true } },
              },
            },
          },
          orderBy: [{ familyName: "asc" }, { givenName: "asc" }],
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
        }),
        tx.student.count({ where }),
      ]);

      return {
        data: students.map((student) => {
          const enrollment = student.enrollments[0];
          return {
            id: student.id,
            matricule: student.matricule,
            fullName: `${student.givenName} ${student.familyName}`,
            lifecycleStatus: student.lifecycleStatus,
            ...(input.includeCustomFields ? { customFields: student.customFields } : {}),
            ...(input.includeGuardianContact ? {
              guardianName: student.guardianName,
              guardianRelationship: student.guardianRelationship,
              guardianPhone: student.guardianPhone,
              guardianEmail: student.guardianEmail,
            } : {}),
            enrollmentId: enrollment?.id ?? null,
            sectionId: enrollment?.classroom.sectionId ?? null,
            classId: enrollment?.classroomId ?? null,
            academicYearId: enrollment?.academicYearId ?? null,
            class: enrollment?.classroom.name ?? null,
            academicYear: enrollment?.year.name ?? null,
          };
        }),
        pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) },
      };
    });
  }

  async createStudent(input: V2CreateStudentInput) {
    try {
      return await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const [school, section, year, classroom] = await Promise.all([
          tx.school.findFirst({ where: { id: input.schoolId, status: "ACTIVE" }, select: { code: true } }),
          tx.section.findFirst({ where: { id: input.sectionId, schoolId: input.schoolId, state: "ACTIVE" }, select: { id: true } }),
          tx.academicYear.findFirst({ where: { id: input.academicYearId, schoolId: input.schoolId }, select: { id: true } }),
          tx.classroom.findFirst({ where: { id: input.classroomId, schoolId: input.schoolId, academicYearId: input.academicYearId, sectionId: input.sectionId, active: true }, select: { id: true } }),
        ]);
        if (!school || !section || !year || !classroom) {
          throw new ForbiddenException({ code: "ENROLLMENT_SCOPE_INVALID", message: "Choose an active classroom, section, and academic year in this school." });
        }

        const suppliedMatricule = input.matricule?.trim().toUpperCase();
        let matricule = suppliedMatricule;
        if (matricule && await tx.student.findFirst({ where: { schoolId: input.schoolId, matricule: { equals: matricule, mode: "insensitive" } }, select: { id: true } })) {
          throw new ConflictException({ code: "MATRICULE_ALREADY_USED", message: "That matricule is already in use in this school." });
        }
        if (!matricule) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const candidate = `ST-${school.code}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
            if (!await tx.student.findFirst({ where: { schoolId: input.schoolId, matricule: candidate }, select: { id: true } })) {
              matricule = candidate;
              break;
            }
          }
          if (!matricule) throw new ConflictException({ code: "MATRICULE_GENERATION_FAILED", message: "Could not generate a unique student matricule. Please retry." });
        }

        const student = await tx.student.create({
          data: {
            schoolId: input.schoolId,
            matricule,
            givenName: input.givenName,
            familyName: input.familyName,
            ...(input.gender ? { gender: input.gender } : {}),
            ...(input.guardianName !== undefined ? { guardianName: input.guardianName } : {}),
            ...(input.guardianRelationship !== undefined ? { guardianRelationship: input.guardianRelationship } : {}),
            ...(input.guardianPhone !== undefined ? { guardianPhone: input.guardianPhone } : {}),
            ...(input.guardianEmail !== undefined ? { guardianEmail: input.guardianEmail } : {}),
            ...(input.customFields ? { customFields: input.customFields as Prisma.InputJsonValue } : {}),
          },
          select: { id: true, matricule: true, givenName: true, familyName: true, guardianName: true, guardianRelationship: true, guardianPhone: true, guardianEmail: true, customFields: true },
        });
        const enrollment = await tx.enrollment.create({
          data: { schoolId: input.schoolId, studentId: student.id, academicYearId: year.id, classroomId: classroom.id },
          select: { id: true },
        });
        const placement = await tx.enrollmentPlacement.create({
          data: {
            schoolId: input.schoolId,
            enrollmentId: enrollment.id,
            academicYearId: year.id,
            classroomId: classroom.id,
            placedById: input.actorId,
            effectiveFrom: new Date(),
            reason: "Initial enrollment",
          },
          select: { id: true },
        });
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "STUDENT_CREATED",
            targetType: "Student",
            targetId: student.id,
            requestId: input.requestId,
            metadata: {
              enrollmentId: enrollment.id,
              placementId: placement.id,
              classroomId: classroom.id,
              academicYearId: year.id,
              matriculeGenerated: !suppliedMatricule,
              guardianContactProvided: Boolean(input.guardianName || input.guardianRelationship || input.guardianPhone || input.guardianEmail),
            },
          },
        });
        return { data: { ...student, classId: classroom.id, academicYearId: year.id } };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ConflictException({ code: "MATRICULE_ALREADY_USED", message: "The matricule collided with another record. Retry the operation." });
      }
      throw error;
    }
  }

  async importStudents(input: { schoolId: string; actorId: string; requestId: string; dryRun: boolean; rows: unknown[] }) {
    if (!Array.isArray(input.rows) || input.rows.length < 1 || input.rows.length > 500) {
      throw new BadRequestException({ code: "INVALID_STUDENT_IMPORT", message: "Import between 1 and 500 student rows." });
    }
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const issues: { row: number; message: string }[] = [];
      const valid: V2StudentImportRow[] = [];
      const seen = new Set<string>();

      for (const [index, rawRow] of input.rows.entries()) {
        const parsedRow = studentImportRowSchema.safeParse(rawRow);
        if (!parsedRow.success) {
          issues.push({ row: index + 2, message: parsedRow.error.issues.map(({ message }) => message).join("; ") });
          continue;
        }
        const row = parsedRow.data;
        const matricule = row.matricule.toUpperCase();
        const exists = await tx.student.findFirst({
          where: { schoolId: input.schoolId, matricule: { equals: matricule, mode: "insensitive" } },
          select: { id: true },
        });
        if (seen.has(matricule) || exists) {
          issues.push({ row: index + 2, message: "Matricule already exists or is duplicated in this file." });
          continue;
        }

        const classroom = await tx.classroom.findFirst({
          where: { id: row.classId, schoolId: input.schoolId, sectionId: row.sectionId, academicYearId: row.academicYearId, active: true },
          select: { id: true },
        });
        if (!classroom) {
          issues.push({ row: index + 2, message: "Class and academic year must belong to the selected section in this school." });
          continue;
        }

        seen.add(matricule);
        valid.push({
          givenName: row.givenName,
          familyName: row.familyName,
          matricule,
          sectionId: row.sectionId,
          classId: row.classId,
          academicYearId: row.academicYearId,
          ...(row.gender !== undefined ? { gender: row.gender } : {}),
          ...(row.guardianName !== undefined ? { guardianName: row.guardianName } : {}),
          ...(row.guardianRelationship !== undefined ? { guardianRelationship: row.guardianRelationship } : {}),
          ...(row.guardianPhone !== undefined ? { guardianPhone: row.guardianPhone } : {}),
          ...(row.guardianEmail !== undefined ? { guardianEmail: row.guardianEmail } : {}),
          ...(row.customFields !== undefined ? { customFields: row.customFields } : {}),
        });
      }

      const importedRows = !input.dryRun && issues.length === 0 ? valid.length : 0;
      if (importedRows > 0) {
        for (const row of valid) {
          const student = await tx.student.create({
            data: {
              schoolId: input.schoolId,
              matricule: row.matricule,
              givenName: row.givenName,
              familyName: row.familyName,
              ...(row.gender ? { gender: row.gender } : {}),
              ...(row.guardianName !== undefined ? { guardianName: row.guardianName } : {}),
              ...(row.guardianRelationship !== undefined ? { guardianRelationship: row.guardianRelationship } : {}),
              ...(row.guardianPhone !== undefined ? { guardianPhone: row.guardianPhone } : {}),
              ...(row.guardianEmail !== undefined ? { guardianEmail: row.guardianEmail } : {}),
              ...(row.customFields ? { customFields: row.customFields as Prisma.InputJsonValue } : {}),
            },
            select: { id: true },
          });
          const enrollment = await tx.enrollment.create({
            data: { schoolId: input.schoolId, studentId: student.id, academicYearId: row.academicYearId, classroomId: row.classId },
            select: { id: true },
          });
          await tx.enrollmentPlacement.create({
            data: {
              schoolId: input.schoolId,
              enrollmentId: enrollment.id,
              academicYearId: row.academicYearId,
              classroomId: row.classId,
              placedById: input.actorId,
              effectiveFrom: new Date(),
              reason: "Initial enrollment from student import",
            },
          });
        }
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "STUDENT_CSV_IMPORTED",
            targetType: "Student",
            targetId: input.schoolId,
            requestId: input.requestId,
            metadata: { rowCount: valid.length },
          },
        });
      }

      return { data: { dryRun: input.dryRun, validRows: valid.length, importedRows, issues } };
    }).catch((error: unknown) => {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ConflictException({ code: "MATRICULE_ALREADY_USED", message: "A matricule was claimed by another request. Retry the import." });
      }
      throw error;
    });
  }

  async exportStudents(input: { schoolId: string; actorId: string; requestId: string }) {
    return this.prisma.withSchool(input.schoolId, async (tx) => {
      const rows = await tx.student.findMany({
        where: { schoolId: input.schoolId },
        select: {
          matricule: true,
          givenName: true,
          familyName: true,
          gender: true,
          guardianName: true,
          guardianRelationship: true,
          guardianPhone: true,
          guardianEmail: true,
          customFields: true,
          enrollments: {
            where: { schoolId: input.schoolId, status: "ACTIVE" },
            take: 1,
            orderBy: { createdAt: "desc" },
            select: { classroom: { select: { sectionId: true } }, classroomId: true, academicYearId: true },
          },
        },
        orderBy: [{ familyName: "asc" }, { givenName: "asc" }],
      });
      const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
      const lines = [
        "matricule,givenName,familyName,sectionId,classId,academicYearId,previousSchool,birthDate,needsTransport,guardianName,guardianRelationship,guardianPhone,guardianEmail,gender",
        ...rows.map((row) => {
          const fields = row.customFields && typeof row.customFields === "object" && !Array.isArray(row.customFields)
            ? row.customFields as Record<string, unknown>
            : {};
          const enrollment = row.enrollments[0];
          return [
            row.matricule,
            row.givenName,
            row.familyName,
            enrollment?.classroom.sectionId,
            enrollment?.classroomId,
            enrollment?.academicYearId,
            fields.previousSchool,
            fields.birthDate,
            fields.needsTransport,
            row.guardianName,
            row.guardianRelationship,
            row.guardianPhone,
            row.guardianEmail,
            row.gender,
          ].map(quote).join(",");
        }),
      ];
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: "STUDENT_CSV_EXPORTED",
          targetType: "Student",
          targetId: input.schoolId,
          requestId: input.requestId,
          metadata: { rowCount: rows.length },
        },
      });
      return { data: { csv: lines.join("\r\n"), filename: "students.csv", rowCount: rows.length } };
    });
  }

  async updateStudent(schoolId: string, studentId: string, actorId: string, requestId: string, input: { givenName: string; familyName: string; gender?: string | null; guardianName?: string | null; guardianRelationship?: string | null; guardianPhone?: string | null; guardianEmail?: string | null; customFields?: Record<string, unknown> }) {
    return this.prisma.withSchoolSerializable(schoolId, async (tx) => {
      const student = await tx.student.findFirst({ where: { id: studentId, schoolId }, select: { id: true } });
      if (!student) throw new NotFoundException({ code: "STUDENT_NOT_FOUND" });
      const updated = await tx.student.update({
        where: { id: student.id },
        data: {
          givenName: input.givenName,
          familyName: input.familyName,
          ...(input.gender !== undefined ? { gender: input.gender } : {}),
          ...(input.guardianName !== undefined ? { guardianName: input.guardianName } : {}),
          ...(input.guardianRelationship !== undefined ? { guardianRelationship: input.guardianRelationship } : {}),
          ...(input.guardianPhone !== undefined ? { guardianPhone: input.guardianPhone } : {}),
          ...(input.guardianEmail !== undefined ? { guardianEmail: input.guardianEmail } : {}),
          ...(input.customFields ? { customFields: input.customFields as Prisma.InputJsonValue } : {}),
        },
        select: { id: true, matricule: true, givenName: true, familyName: true, gender: true, guardianName: true, guardianRelationship: true, guardianPhone: true, guardianEmail: true, customFields: true },
      });
      await tx.auditEvent.create({
        data: {
          schoolId,
          actorId,
          action: "STUDENT_PROFILE_UPDATED",
          targetType: "Student",
          targetId: student.id,
          requestId,
          metadata: {
            customFieldsUpdated: input.customFields !== undefined,
            guardianContactUpdated: input.guardianName !== undefined || input.guardianRelationship !== undefined || input.guardianPhone !== undefined || input.guardianEmail !== undefined,
          },
        },
      });
      return { data: updated };
    });
  }

  async completeStudentLifecycle(input: { schoolId: string; studentId: string; actorId: string; requestId: string; action: "ARCHIVE" | "GRADUATE" | "TRANSFERRED_OUT" | "LEFT" }) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const student = await tx.student.findFirst({
        where: { id: input.studentId, schoolId: input.schoolId, lifecycleStatus: "ACTIVE" },
        select: { id: true },
      });
      if (!student) throw new NotFoundException({ code: "ACTIVE_STUDENT_NOT_FOUND" });

      const now = new Date();
      const enrollmentStatus = input.action === "GRADUATE" ? "COMPLETED" : "WITHDRAWN";
      const lifecycleStatus = input.action === "ARCHIVE"
        ? "ARCHIVED"
        : input.action === "GRADUATE"
          ? "GRADUATED"
          : input.action;
      const reason = input.action === "ARCHIVE"
        ? "Student archived"
        : input.action === "GRADUATE"
          ? "Student graduated"
          : input.action === "TRANSFERRED_OUT"
            ? "Student transferred out"
            : "Student left school";
      const auditAction = input.action === "ARCHIVE"
        ? "STUDENT_ARCHIVED"
        : input.action === "GRADUATE"
          ? "STUDENT_GRADUATED"
          : input.action === "TRANSFERRED_OUT"
            ? "STUDENT_TRANSFERRED_OUT"
            : "STUDENT_LEFT";
      const activeEnrollments = await tx.enrollment.findMany({
        where: { schoolId: input.schoolId, studentId: student.id, status: "ACTIVE" },
        select: { id: true, classroomId: true },
      });
      if (activeEnrollments.length) {
        const activePlacements = await tx.enrollmentPlacement.findMany({
          where: {
            schoolId: input.schoolId,
            enrollmentId: { in: activeEnrollments.map(({ id }) => id) },
            effectiveTo: null,
          },
          select: { enrollmentId: true, classroomId: true },
        });
        const placementByEnrollment = new Map(activePlacements.map((placement) => [placement.enrollmentId, placement.classroomId]));
        if (placementByEnrollment.size !== activeEnrollments.length || activeEnrollments.some((enrollment) => placementByEnrollment.get(enrollment.id) !== enrollment.classroomId)) {
          throw new ConflictException({ code: "ACTIVE_PLACEMENT_MISMATCH" });
        }
        await tx.enrollmentPlacement.updateMany({
          where: { schoolId: input.schoolId, enrollmentId: { in: activeEnrollments.map(({ id }) => id) }, effectiveTo: null },
          data: { effectiveTo: now, reason },
        });
        await tx.enrollment.updateMany({
          where: { id: { in: activeEnrollments.map(({ id }) => id) }, schoolId: input.schoolId, status: "ACTIVE" },
          data: { status: enrollmentStatus, version: { increment: 1 } },
        });
      }
      await tx.student.update({ where: { id: student.id }, data: { lifecycleStatus } });
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: auditAction,
          targetType: "Student",
          targetId: student.id,
          requestId: input.requestId,
          metadata: { enrollmentCount: activeEnrollments.length, lifecycleStatus },
        },
      });
      return { data: { lifecycleStatus } };
    });
  }
}
