import { Body, ConflictException, Controller, ForbiddenException, Get, Inject, Param, Patch, Post, Query, Req, UseGuards, BadRequestException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "./prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";
import type { Prisma } from "./generated/prisma/client.js";
import { markValueSchema } from "@academy/contracts";
import { randomUUID, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { z } from "zod";

const studentCreateSchema = z.object({
  givenName: z.string().trim().min(1).max(100),
  familyName: z.string().trim().min(1).max(100),
  gender: z.string().trim().min(1).max(20).optional(),
  matricule: z.string().trim().min(1).max(50).optional(),
  sectionId: z.string().uuid(),
  classId: z.string().uuid(),
  academicYearId: z.string().uuid(),
});
const studentUpdateSchema = z.object({ givenName: z.string().trim().min(1).max(100), familyName: z.string().trim().min(1).max(100), gender: z.string().trim().min(1).max(20).nullable().optional() });
const enrollmentTransferSchema = z.object({ enrollmentId: z.string().uuid(), sectionId: z.string().uuid(), classId: z.string().uuid(), academicYearId: z.string().uuid() });
const staffCreateSchema = z.object({ fullName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(254), role: z.enum(["TEACHER", "EXAM_OFFICER", "BURSAR"]) });

function pageParams(raw: Record<string, string | undefined>) {
  const page = Math.max(1, Math.min(100_000, Number.parseInt(raw.page ?? "1", 10) || 1));
  const pageSize = Math.max(1, Math.min(30, Number.parseInt(raw.pageSize ?? "20", 10) || 20));
  return { page, pageSize };
}

@ApiTags("school-mobile")
@Controller("v1/mobile")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class MobileController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("overview")
  @ApiOperation({ summary: "Return a tenant-scoped mobile overview for the signed-in school role" })
  async overview(@Req() request: SchoolRequest) {
    const principal = request.principal!;
    const role = principal.role;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR", "PARENT"].includes(role)) {
      throw new ForbiddenException({ code: "MOBILE_ROLE_NOT_ALLOWED", message: "This account uses the web workspace." });
    }

    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      if (role === "TEACHER") {
        const [assignments, missingMarks] = await Promise.all([
          tx.subjectOffering.count({ where: { tenantId: principal.tenantId, teacherId: principal.memberId, active: true } }),
          tx.mark.count({ where: { tenantId: principal.tenantId, status: "MISSING", assessment: { offering: { teacherId: principal.memberId } } } }),
        ]);
        return { role, cards: [
          { key: "assignments", label: "Assigned classes", value: assignments, note: "Active class and subject offerings" },
          { key: "missingMarks", label: "Marks to enter", value: missingMarks, note: "Marks still marked missing" },
        ] };
      }
      if (role === "EXAM_OFFICER") {
        const [assessments, submittedRuns] = await Promise.all([
          tx.assessment.count({ where: { tenantId: principal.tenantId } }),
          tx.resultRun.count({ where: { tenantId: principal.tenantId, status: "SUBMITTED" } }),
        ]);
        return { role, cards: [
          { key: "assessments", label: "Assessments", value: assessments, note: "Configured in this institution" },
          { key: "submittedRuns", label: "Submitted result runs", value: submittedRuns, note: "Ready for examination review" },
        ] };
      }
      if (role === "BURSAR") {
        const learners = await tx.enrollment.count({ where: { tenantId: principal.tenantId, status: "ACTIVE" } });
        return { role, cards: [
          { key: "learners", label: "Active learner enrolments", value: learners, note: "Across the institution" },
        ] };
      }
      if (role === "PARENT") {
        const childCount = await tx.parentStudentAccess.count({ where: { tenantId: principal.tenantId, memberId: principal.memberId, active: true } });
        const publishedResults = await tx.resultRun.count({ where: { tenantId: principal.tenantId, status: "PUBLISHED", schoolClass: { enrollments: { some: { status: "ACTIVE", student: { parentAccess: { some: { memberId: principal.memberId, active: true } } } } } } } });
        return { role, cards: [
          { key: "children", label: "Linked children", value: childCount, note: "Children linked to this account" },
          { key: "publishedResults", label: "Published results", value: publishedResults, note: "Released by the school" },
        ] };
      }
      const [students, staff, classes, pendingReviews] = await Promise.all([
        tx.enrollment.count({ where: { tenantId: principal.tenantId, status: "ACTIVE" } }),
        tx.tenantMember.count({ where: { tenantId: principal.tenantId, status: "ACTIVE", role: { in: ["TEACHER", "EXAM_OFFICER", "BURSAR"] } } }),
        tx.schoolClass.count({ where: { tenantId: principal.tenantId, active: true } }),
        tx.resultRun.count({ where: { tenantId: principal.tenantId, status: "SUBMITTED" } }),
      ]);
      return { role, cards: [
        { key: "students", label: "Active enrolments", value: students, note: "Current student placements" },
        { key: "staff", label: "School staff", value: staff, note: "Active teaching and school staff" },
        { key: "classes", label: "Classes", value: classes, note: "Active class groups" },
        { key: "pendingReviews", label: role === "PRINCIPAL" ? "Result approvals" : "Submitted results", value: pendingReviews, note: "Awaiting authorized school review" },
      ] };
    });
    return { data };
  }

  @Get("students")
  @ApiOperation({ summary: "List authorized active student enrolments with pagination" })
  async students(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    const role = principal.role;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR"].includes(role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Student records are not available to this role." });
    }
    const { page, pageSize } = pageParams(raw);
    const query = (raw.query ?? "").trim().slice(0, 100);
    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const classIds = role === "TEACHER" ? (await tx.subjectOffering.findMany({
        where: { tenantId: principal.tenantId, teacherId: principal.memberId, active: true },
        select: { classId: true },
      })).map((item) => item.classId) : undefined;
      const where: Prisma.StudentWhereInput = {
        tenantId: principal.tenantId,
        ...(query ? { OR: [
          { matricule: { contains: query, mode: "insensitive" } },
          { givenName: { contains: query, mode: "insensitive" } },
          { familyName: { contains: query, mode: "insensitive" } },
        ] } : {}),
        enrollments: { some: { tenantId: principal.tenantId, status: "ACTIVE", ...(classIds ? { classId: { in: classIds } } : {}) } },
      };
      const [items, total] = await Promise.all([
        tx.student.findMany({
          where,
          select: { id: true, matricule: true, givenName: true, familyName: true, enrollments: { where: { status: "ACTIVE", ...(classIds ? { classId: { in: classIds } } : {}) }, take: 1, select: { id: true, sectionId: true, classId: true, academicYearId: true, schoolClass: { select: { id: true, name: true } }, academicYear: { select: { name: true } } } } },
          orderBy: [{ familyName: "asc" }, { givenName: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
        }), tx.student.count({ where }),
      ]);
      return { items: items.map((item) => ({ id: item.id, matricule: item.matricule, fullName: `${item.givenName} ${item.familyName}`, enrollmentId: item.enrollments[0]?.id ?? null, sectionId: item.enrollments[0]?.sectionId ?? null, classId: item.enrollments[0]?.classId ?? null, academicYearId: item.enrollments[0]?.academicYearId ?? null, class: item.enrollments[0]?.schoolClass.name ?? null, academicYear: item.enrollments[0]?.academicYear.name ?? null })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: data.items, pagination: data.pagination };
  }

  @Post("students")
  @ApiOperation({ summary: "Create a student and initial enrollment with a stable tenant-unique matricule" })
  async createStudent(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Only school administrators and principals can create student records." });
    const parsed = studentCreateSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT", issues: parsed.error.issues });
    const input = parsed.data;
    const matricule = input.matricule?.trim().toUpperCase();
    try {
      const created = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
        const [tenant, schoolClass, academicYear] = await Promise.all([
          tx.tenant.findUnique({ where: { id: actor.tenantId }, select: { code: true, academicSetupReviewRequired: true } }),
          tx.schoolClass.findFirst({ where: { id: input.classId, tenantId: actor.tenantId, active: true, sectionId: input.sectionId }, select: { id: true, sectionId: true } }),
          tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId: actor.tenantId, sectionId: input.sectionId }, select: { id: true, sectionId: true } }),
        ]);
        if (!tenant || !schoolClass || !academicYear) throw new ForbiddenException({ code: "ENROLLMENT_SCOPE_INVALID", message: "Choose an active class and academic year in this institution." });
        if (tenant.academicSetupReviewRequired || !schoolClass.sectionId || schoolClass.sectionId !== academicYear.sectionId) throw new ConflictException({ code: "SECTION_REVIEW_REQUIRED", message: "Resolve the class and academic year section mapping before creating enrollments." });
        let assignedMatricule = matricule;
        if (assignedMatricule && await tx.student.findFirst({ where: { tenantId: actor.tenantId, matricule: { equals: assignedMatricule, mode: "insensitive" } }, select: { id: true } })) throw new ConflictException({ code: "MATRICULE_ALREADY_USED", message: "That matricule is already in use in this institution." });
        if (!assignedMatricule) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const candidate = `ST-${tenant.code}-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
            if (!(await tx.student.findFirst({ where: { tenantId: actor.tenantId, matricule: candidate }, select: { id: true } }))) { assignedMatricule = candidate; break; }
          }
          if (!assignedMatricule) throw new ConflictException({ code: "MATRICULE_GENERATION_FAILED", message: "Could not generate a unique student matricule. Please retry." });
        }
        const student = await tx.student.create({ data: { tenantId: actor.tenantId, matricule: assignedMatricule, givenName: input.givenName, familyName: input.familyName, ...(input.gender ? { gender: input.gender } : {}) }, select: { id: true, matricule: true, givenName: true, familyName: true } });
        const enrollment = await tx.enrollment.create({ data: { tenantId: actor.tenantId, sectionId: schoolClass.sectionId, studentId: student.id, classId: schoolClass.id, academicYearId: academicYear.id }, select: { id: true } });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_CREATED", targetType: "Student", targetId: student.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { enrollmentId: enrollment.id, classId: schoolClass.id, academicYearId: academicYear.id, matriculeGenerated: !matricule } } });
        return { ...student, classId: schoolClass.id, academicYearId: academicYear.id };
      });
      return { data: created };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "MATRICULE_ALREADY_USED", message: "The matricule collided with another record. Retry the operation." });
      throw error;
    }
  }

  @Patch("students/:studentId")
  @ApiOperation({ summary: "Update a student profile without changing historical enrollment records" })
  async updateStudent(@Req() request: SchoolRequest, @Param("studentId") studentId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = studentUpdateSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const student = await tx.student.findFirst({ where: { id: studentId, tenantId: actor.tenantId }, select: { id: true } });
      if (!student) throw new ForbiddenException({ code: "STUDENT_NOT_AVAILABLE" });
      const updated = await tx.student.update({ where: { id: studentId }, data: { givenName: parsed.data.givenName, familyName: parsed.data.familyName, ...(parsed.data.gender !== undefined ? { gender: parsed.data.gender } : {}) }, select: { id: true, matricule: true, givenName: true, familyName: true, gender: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_PROFILE_UPDATED", targetType: "Student", targetId: studentId, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: updated };
    });
  }

  @Post("students/:studentId/transfer")
  @ApiOperation({ summary: "Create a new enrollment and close the current placement" })
  async transferStudent(@Req() request: SchoolRequest, @Param("studentId") studentId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = enrollmentTransferSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_TRANSFER", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const [current, tenant, schoolClass, academicYear] = await Promise.all([
        tx.enrollment.findFirst({ where: { id: parsed.data.enrollmentId, studentId, tenantId: actor.tenantId, status: "ACTIVE" }, select: { id: true, classId: true, academicYearId: true } }),
        tx.tenant.findUnique({ where: { id: actor.tenantId }, select: { academicSetupReviewRequired: true } }),
        tx.schoolClass.findFirst({ where: { id: parsed.data.classId, tenantId: actor.tenantId, sectionId: parsed.data.sectionId, active: true }, select: { id: true } }),
        tx.academicYear.findFirst({ where: { id: parsed.data.academicYearId, tenantId: actor.tenantId, sectionId: parsed.data.sectionId }, select: { id: true } }),
      ]);
      if (!current) throw new ConflictException({ code: "ACTIVE_ENROLLMENT_NOT_FOUND" });
      if (tenant?.academicSetupReviewRequired || !schoolClass || !academicYear) throw new ConflictException({ code: "SECTION_REVIEW_REQUIRED" });
      if (current.classId === schoolClass.id && current.academicYearId === academicYear.id) throw new ConflictException({ code: "TRANSFER_UNCHANGED" });
      await tx.enrollment.update({ where: { id: current.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
      const next = await tx.enrollment.create({ data: { tenantId: actor.tenantId, sectionId: parsed.data.sectionId, studentId, classId: schoolClass.id, academicYearId: academicYear.id }, select: { id: true, classId: true, academicYearId: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_TRANSFERRED", targetType: "Enrollment", targetId: next.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { previousEnrollmentId: current.id, previousClassId: current.classId, previousAcademicYearId: current.academicYearId, classId: next.classId, academicYearId: next.academicYearId } } });
      return { data: next };
    });
  }

  @Get("children")
  @ApiOperation({ summary: "List only children linked to the signed-in parent account" })
  async children(@Req() request: SchoolRequest) {
    const principal = request.principal!;
    if (principal.role !== "PARENT") throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Child records are available only to parent accounts." });
    const data = await this.prisma.withTenant(principal.tenantId, (tx) => tx.parentStudentAccess.findMany({
      where: { tenantId: principal.tenantId, memberId: principal.memberId, active: true },
      select: { student: { select: { id: true, matricule: true, givenName: true, familyName: true, enrollments: { where: { status: "ACTIVE" }, take: 1, select: { schoolClass: { select: { name: true } }, academicYear: { select: { name: true } } } } } } },
      orderBy: { student: { familyName: "asc" } },
    }));
    return { data: data.map(({ student }) => ({ id: student.id, matricule: student.matricule, fullName: `${student.givenName} ${student.familyName}`, class: student.enrollments[0]?.schoolClass.name ?? null, academicYear: student.enrollments[0]?.academicYear.name ?? null })) };
  }

  @Get("staff")
  @ApiOperation({ summary: "List institution staff available to school administrators and principals" })
  async staff(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(principal.role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Staff records are not available to this role." });
    }
    const { page, pageSize } = pageParams(raw);
    const query = (raw.query ?? "").trim().slice(0, 100);
    const where: Prisma.TenantMemberWhereInput = {
      tenantId: principal.tenantId,
      role: { in: ["TEACHER", "EXAM_OFFICER", "BURSAR"] },
      ...(query ? { OR: [{ fullName: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } }] } : {}),
    };
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.tenantMember.findMany({ where, select: { id: true, fullName: true, email: true, role: true, status: true }, orderBy: [{ status: "asc" }, { fullName: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.tenantMember.count({ where }),
      ]);
      return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: result.items, pagination: result.pagination };
  }

  @Post("staff/invite")
  @ApiOperation({ summary: "Create an institution staff account with a one-time temporary password" })
  async inviteStaff(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = staffCreateSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STAFF", issues: parsed.error.issues });
    const email = parsed.data.email.toLocaleLowerCase("en-US");
    const temporaryPassword = randomBytes(15).toString("base64url");
    try {
      const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
        const member = await tx.tenantMember.create({ data: { tenantId: actor.tenantId, email, normalizedEmail: email, fullName: parsed.data.fullName, role: parsed.data.role, passwordHash: await argon2.hash(temporaryPassword), mustResetPassword: true }, select: { id: true, fullName: true, email: true, role: true, status: true } });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STAFF_ACCOUNT_CREATED", targetType: "TenantMember", targetId: member.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { role: member.role } } });
        return member;
      });
      return { data, temporaryPassword };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "STAFF_EMAIL_ALREADY_USED" });
      throw error;
    }
  }

  @Patch("staff/:memberId/status")
  @ApiOperation({ summary: "Activate or deactivate school staff and revoke sessions on suspension" })
  async setStaffStatus(@Req() request: SchoolRequest, @Param("memberId") memberId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STAFF_STATUS" });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const changed = await tx.tenantMember.updateMany({ where: { id: memberId, tenantId: actor.tenantId, role: { in: ["TEACHER", "EXAM_OFFICER", "BURSAR"] } }, data: { status: parsed.data.status, version: { increment: 1 } } });
      if (changed.count !== 1) throw new ForbiddenException({ code: "STAFF_NOT_AVAILABLE" });
      const member = await tx.tenantMember.findUniqueOrThrow({ where: { id: memberId }, select: { id: true, fullName: true, email: true, role: true, status: true } });
      if (member.status === "INACTIVE") await tx.authSession.updateMany({ where: { tenantId: actor.tenantId, memberId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: member.status === "ACTIVE" ? "STAFF_ACCOUNT_ACTIVATED" : "STAFF_ACCOUNT_DEACTIVATED", targetType: "TenantMember", targetId: memberId, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: member };
    });
  }

  @Get("classes")
  @ApiOperation({ summary: "List class groups available to the signed-in school role" })
  async classes(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    const role = principal.role;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER"].includes(role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Class records are not available to this role." });
    }
    const { page, pageSize } = pageParams(raw);
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const offerings = await tx.subjectOffering.findMany({ where: { tenantId: principal.tenantId, active: true, ...(role === "TEACHER" ? { teacherId: principal.memberId } : {}) }, select: { classId: true, subject: { select: { name: true } }, teacher: { select: { fullName: true } } } });
      const classIds = [...new Set(offerings.map((item) => item.classId))];
      const where = { tenantId: principal.tenantId, active: true, ...(role === "TEACHER" ? { id: { in: classIds } } : {}) };
      const [items, total] = await Promise.all([
        tx.schoolClass.findMany({ where, select: { id: true, name: true, level: true, enrollments: { where: { status: "ACTIVE" }, select: { id: true } } }, orderBy: [{ position: "asc" }, { name: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.schoolClass.count({ where }),
      ]);
      return { items: items.map((item) => ({ id: item.id, name: item.name, level: item.level, learnerCount: item.enrollments.length, subjects: [...new Set(offerings.filter((offering) => offering.classId === item.id).map((offering) => offering.subject.name))] })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: result.items, pagination: result.pagination };
  }

  @Get("assignments")
  @ApiOperation({ summary: "List assessment offerings available to teacher and academic review roles" })
  async assignments(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    const role = principal.role;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER"].includes(role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Assessment assignments are not available to this role." });
    }
    const { page, pageSize } = pageParams(raw);
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const where = { tenantId: principal.tenantId, active: true, ...(role === "TEACHER" ? { teacherId: principal.memberId } : {}) };
      const [items, total] = await Promise.all([tx.subjectOffering.findMany({
        where,
        select: { id: true, coefficient: true, maxMark: true, schoolClass: { select: { id: true, name: true } }, subject: { select: { id: true, name: true } }, assessments: { select: { id: true, name: true, maxMark: true, period: { select: { id: true, name: true, academicYear: { select: { name: true } } } }, _count: { select: { marks: true } } }, orderBy: { position: "asc" } } },
        orderBy: [{ schoolClass: { position: "asc" } }, { subject: { name: "asc" } }], skip: (page - 1) * pageSize, take: pageSize,
      }), tx.subjectOffering.count({ where })]);
      return { items: items.map((item) => ({ id: item.id, classId: item.schoolClass.id, className: item.schoolClass.name, subjectId: item.subject.id, subjectName: item.subject.name, coefficient: Number(item.coefficient), maxMark: Number(item.maxMark), assessments: item.assessments.map((assessment) => ({ id: assessment.id, name: assessment.name, maxMark: Number(assessment.maxMark), periodId: assessment.period.id, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name, marksEntered: assessment._count.marks })) })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: result.items, pagination: result.pagination };
  }

  @Get("assessments/:assessmentId/roster")
  @ApiOperation({ summary: "Get the authorized roster and current marks for one assigned assessment" })
  async assessmentRoster(@Req() request: SchoolRequest, @Param("assessmentId") assessmentId: string) {
    const principal = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER"].includes(principal.role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Assessment rosters are not available to this role." });
    }
    return this.prisma.withTenant(principal.tenantId, async (tx) => {
      const assessment = await tx.assessment.findFirst({ where: { id: assessmentId, tenantId: principal.tenantId }, select: { id: true, maxMark: true, periodId: true, offering: { select: { classId: true, teacherId: true, schoolClass: { select: { name: true } }, subject: { select: { name: true } } } }, period: { select: { name: true, academicYearId: true, academicYear: { select: { name: true } } } } } });
      if (!assessment) throw new ForbiddenException({ code: "ASSESSMENT_NOT_AVAILABLE", message: "This assessment is not available to your account." });
      if (principal.role === "TEACHER" && assessment.offering.teacherId !== principal.memberId) {
        throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "This assessment is no longer assigned to your account." });
      }
      const run = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: principal.tenantId, periodId: assessment.periodId, classId: assessment.offering.classId } }, select: { status: true } });
      const enrollments = await tx.enrollment.findMany({
        where: { tenantId: principal.tenantId, classId: assessment.offering.classId, academicYearId: assessment.period.academicYearId, status: "ACTIVE" },
        select: { id: true, student: { select: { id: true, matricule: true, givenName: true, familyName: true } }, marks: { where: { assessmentId }, select: { score: true, status: true, version: true }, take: 1 } },
        orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }],
      });
        return { data: { assessment: { id: assessment.id, maxMark: Number(assessment.maxMark), className: assessment.offering.schoolClass.name, subjectName: assessment.offering.subject.name, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name }, locked: Boolean(run && !["DRAFT", "RETURNED", "REOPENED"].includes(run.status)), students: enrollments.map((item) => ({ enrollmentId: item.id, studentId: item.student.id, matricule: item.student.matricule, fullName: `${item.student.givenName} ${item.student.familyName}`, score: item.marks[0]?.score === null || item.marks[0]?.score === undefined ? null : Number(item.marks[0].score), status: item.marks[0]?.status ?? "MISSING", version: item.marks[0]?.version ?? 0 })) } };
    });
  }

  @Patch("marks")
  @ApiOperation({ summary: "Save one authorized mark against its expected version" })
  async saveMark(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const parsed = markValueSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_MARK", issues: parsed.error.issues });
    const value = parsed.data;
    if ((value.status === "SCORED") !== (value.score !== null)) throw new BadRequestException({ code: "INVALID_MARK_STATUS", message: "A scored mark needs a score; other statuses must not include one." });
    const principal = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(principal.role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Your role cannot edit marks." });
    }
    try {
      const saved = await this.prisma.withTenantSerializable(principal.tenantId, async (tx) => {
        const assessment = await tx.assessment.findFirst({ where: { tenantId: principal.tenantId, id: value.assessmentId }, select: { maxMark: true, sectionId: true, periodId: true, offering: { select: { classId: true, teacherId: true, sectionId: true } } } });
        const enrollment = await tx.enrollment.findFirst({ where: { tenantId: principal.tenantId, id: value.enrollmentId, status: "ACTIVE" }, select: { sectionId: true, classId: true, academicYearId: true } });
        if (!assessment || !enrollment || enrollment.classId !== assessment.offering.classId) throw new ForbiddenException({ code: "MARK_SCOPE_INVALID", message: "This learner or assessment is outside your authorized class." });
        if (assessment.sectionId !== assessment.offering.sectionId || assessment.sectionId !== enrollment.sectionId) throw new ConflictException({ code: "MARK_SECTION_MISMATCH", message: "This assessment and learner enrollment do not belong to the same academic section." });
        if (principal.role === "TEACHER" && assessment.offering.teacherId !== principal.memberId) throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "This subject is no longer assigned to your account." });
        if (value.score !== null && value.score > Number(assessment.maxMark)) throw new BadRequestException({ code: "MARK_OVER_MAXIMUM", message: "The score is above the assessment maximum." });
        const run = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: principal.tenantId, periodId: assessment.periodId, classId: assessment.offering.classId } }, select: { status: true, sectionId: true } });
        if (run && run.sectionId !== assessment.sectionId) throw new ConflictException({ code: "MARK_SECTION_MISMATCH", message: "This result run is not mapped to the assessment section." });
        if (run && !["DRAFT", "RETURNED", "REOPENED"].includes(run.status)) throw new ConflictException({ code: "RESULT_LOCKED", message: "This result run is locked. The mark was not changed." });
        const where = { tenantId_assessmentId_enrollmentId: { tenantId: principal.tenantId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId } };
        const current = await tx.mark.findUnique({ where, select: { id: true, version: true, score: true, status: true } });
        if ((current?.version ?? 0) !== value.expectedVersion) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        if (current) {
          const changed = await tx.mark.updateMany({ where: { id: current.id, tenantId: principal.tenantId, version: value.expectedVersion }, data: { score: value.score, status: value.status, version: { increment: 1 }, updatedBy: principal.memberId } });
          if (changed.count !== 1) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        } else {
          await tx.mark.create({ data: { tenantId: principal.tenantId, sectionId: assessment.sectionId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId, score: value.score, status: value.status, version: 1, updatedBy: principal.memberId } });
        }
        return tx.mark.findUniqueOrThrow({ where, select: { score: true, status: true, version: true, updatedAt: true } });
      });
      return { data: { ...saved, score: saved.score === null ? null : Number(saved.score) } };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark was saved from another device. Reload it before saving." });
      throw error;
    }
  }

  @Get("results")
  @ApiOperation({ summary: "List published results or result runs the signed-in academic role may review" })
  async results(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    const role = principal.role;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "PARENT"].includes(role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Result records are not available to this role." });
    }
    const { page, pageSize } = pageParams(raw);
    const status = role === "PARENT" ? "PUBLISHED" : undefined;
    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      if (role === "PARENT") {
        const children = await tx.parentStudentAccess.findMany({ where: { tenantId: principal.tenantId, memberId: principal.memberId, active: true }, select: { studentId: true } });
        const enrollments = await tx.enrollment.findMany({ where: { tenantId: principal.tenantId, status: "ACTIVE", studentId: { in: children.map((child) => child.studentId) } }, select: { id: true, sectionId: true, student: { select: { id: true, givenName: true, familyName: true, matricule: true } }, schoolClass: { select: { id: true, name: true } } } });
        const linkedSectionIds = [...new Set(enrollments.map((enrollment) => enrollment.sectionId).filter((id): id is string => id !== null))];
        const runWhere: Prisma.ResultRunWhereInput = { tenantId: principal.tenantId, status: "PUBLISHED", classId: { in: [...new Set(enrollments.map((enrollment) => enrollment.schoolClass.id))] }, sectionId: { in: linkedSectionIds } };
        const [runs, total] = await Promise.all([
          tx.resultRun.findMany({ where: runWhere, select: { id: true, sectionId: true, status: true, publishedAt: true, periodId: true, classId: true, schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } }, snapshots: { orderBy: { version: "desc" }, take: 1, select: { sectionId: true, payload: true } } }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
          tx.resultRun.count({ where: runWhere }),
        ]);
        const entries = runs.flatMap((run) => enrollments.filter((item) => item.schoolClass.id === run.classId && item.sectionId === run.sectionId).map((enrollment) => ({ run, enrollment })));
        const items = entries.flatMap(({ run, enrollment }) => {
          const snapshot = run.snapshots[0]?.payload as { learners?: { studentId: string; marks: { assessmentId: string; score: number | null; status: string }[] }[]; assessments?: { id: string; name: string; subject: { name: string } }[] } | undefined;
          const learner = snapshot?.learners?.find((item) => item.studentId === enrollment.student.id);
          if (!learner || !snapshot?.assessments || run.snapshots[0]?.sectionId !== run.sectionId) return [];
          return [{ id: `${run.id}-${enrollment.id}`, status: run.status, publishedAt: run.publishedAt, schoolClass: run.schoolClass, period: run.period, studentName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, matricule: enrollment.student.matricule, marks: learner.marks.map((mark) => { const assessment = snapshot.assessments!.find((item) => item.id === mark.assessmentId); return { subject: assessment?.subject.name ?? "Subject", assessment: assessment?.name ?? "Assessment", score: mark.score, status: mark.status }; }) }];
        });
        return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
      }
      const classIds = role === "TEACHER" ? (await tx.subjectOffering.findMany({ where: { tenantId: principal.tenantId, teacherId: principal.memberId, active: true }, select: { classId: true } })).map((item) => item.classId) : undefined;
      const where: Prisma.ResultRunWhereInput = { tenantId: principal.tenantId, ...(status ? { status } : {}), ...(classIds ? { classId: { in: classIds } } : {}) };
      const [items, total] = await Promise.all([
        tx.resultRun.findMany({ where, select: { id: true, status: true, version: true, submittedAt: true, approvedAt: true, publishedAt: true, schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } } }, orderBy: [{ submittedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.resultRun.count({ where }),
      ]);
      return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: data.items, pagination: data.pagination };
  }
}
