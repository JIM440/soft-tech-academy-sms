import { Body, ConflictException, Controller, ForbiddenException, Get, Inject, Param, Patch, Query, Req, UseGuards, BadRequestException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "./prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";
import type { Prisma } from "./generated/prisma/client.js";
import { markValueSchema } from "@academy/contracts";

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
          select: { id: true, matricule: true, givenName: true, familyName: true, enrollments: { where: { status: "ACTIVE", ...(classIds ? { classId: { in: classIds } } : {}) }, take: 1, select: { schoolClass: { select: { id: true, name: true } }, academicYear: { select: { name: true } } } } },
          orderBy: [{ familyName: "asc" }, { givenName: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
        }), tx.student.count({ where }),
      ]);
      return { items: items.map((item) => ({ id: item.id, matricule: item.matricule, fullName: `${item.givenName} ${item.familyName}`, class: item.enrollments[0]?.schoolClass.name ?? null, academicYear: item.enrollments[0]?.academicYear.name ?? null })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: data.items, pagination: data.pagination };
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
      status: "ACTIVE",
      ...(query ? { OR: [{ fullName: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } }] } : {}),
    };
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.tenantMember.findMany({ where, select: { id: true, fullName: true, email: true, role: true }, orderBy: [{ fullName: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.tenantMember.count({ where }),
      ]);
      return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: result.items, pagination: result.pagination };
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
      return { data: { assessment: { id: assessment.id, maxMark: Number(assessment.maxMark), className: assessment.offering.schoolClass.name, subjectName: assessment.offering.subject.name, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name }, locked: Boolean(run && !["DRAFT", "REOPENED"].includes(run.status)), students: enrollments.map((item) => ({ enrollmentId: item.id, studentId: item.student.id, matricule: item.student.matricule, fullName: `${item.student.givenName} ${item.student.familyName}`, score: item.marks[0]?.score === null || item.marks[0]?.score === undefined ? null : Number(item.marks[0].score), status: item.marks[0]?.status ?? "MISSING", version: item.marks[0]?.version ?? 0 })) } };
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
      const saved = await this.prisma.withTenant(principal.tenantId, async (tx) => {
        const assessment = await tx.assessment.findFirst({ where: { tenantId: principal.tenantId, id: value.assessmentId }, select: { maxMark: true, periodId: true, offering: { select: { classId: true, teacherId: true } } } });
        const enrollment = await tx.enrollment.findFirst({ where: { tenantId: principal.tenantId, id: value.enrollmentId, status: "ACTIVE" }, select: { classId: true, academicYearId: true } });
        if (!assessment || !enrollment || enrollment.classId !== assessment.offering.classId) throw new ForbiddenException({ code: "MARK_SCOPE_INVALID", message: "This learner or assessment is outside your authorized class." });
        if (principal.role === "TEACHER" && assessment.offering.teacherId !== principal.memberId) throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "This subject is no longer assigned to your account." });
        if (value.score !== null && value.score > Number(assessment.maxMark)) throw new BadRequestException({ code: "MARK_OVER_MAXIMUM", message: "The score is above the assessment maximum." });
        const run = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: principal.tenantId, periodId: assessment.periodId, classId: assessment.offering.classId } }, select: { status: true } });
        if (run && !["DRAFT", "REOPENED"].includes(run.status)) throw new ConflictException({ code: "RESULT_LOCKED", message: "This result run is locked. The mark was not changed." });
        const where = { tenantId_assessmentId_enrollmentId: { tenantId: principal.tenantId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId } };
        const current = await tx.mark.findUnique({ where, select: { id: true, version: true, score: true, status: true } });
        if ((current?.version ?? 0) !== value.expectedVersion) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        if (current) {
          const changed = await tx.mark.updateMany({ where: { id: current.id, tenantId: principal.tenantId, version: value.expectedVersion }, data: { score: value.score, status: value.status, version: { increment: 1 }, updatedBy: principal.memberId } });
          if (changed.count !== 1) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        } else {
          await tx.mark.create({ data: { tenantId: principal.tenantId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId, score: value.score, status: value.status, version: 1, updatedBy: principal.memberId } });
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
    const status = role === "TEACHER" || role === "PARENT" ? "PUBLISHED" : undefined;
    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      if (role === "PARENT") {
        const children = await tx.parentStudentAccess.findMany({ where: { tenantId: principal.tenantId, memberId: principal.memberId, active: true }, select: { studentId: true } });
        const enrollments = await tx.enrollment.findMany({ where: { tenantId: principal.tenantId, status: "ACTIVE", studentId: { in: children.map((child) => child.studentId) } }, select: { id: true, student: { select: { givenName: true, familyName: true, matricule: true } }, schoolClass: { select: { id: true, name: true } } } });
        const runWhere: Prisma.ResultRunWhereInput = { tenantId: principal.tenantId, status: "PUBLISHED", classId: { in: [...new Set(enrollments.map((enrollment) => enrollment.schoolClass.id))] } };
        const [runs, total] = await Promise.all([
          tx.resultRun.findMany({ where: runWhere, select: { id: true, status: true, publishedAt: true, periodId: true, classId: true, schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } } }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
          tx.resultRun.count({ where: runWhere }),
        ]);
        const entries = runs.flatMap((run) => enrollments.filter((item) => item.schoolClass.id === run.classId).map((enrollment) => ({ run, enrollment })));
        const items = await Promise.all(entries.map(async ({ run, enrollment }) => {
          const marks = await tx.mark.findMany({ where: { tenantId: principal.tenantId, enrollmentId: enrollment.id, assessment: { periodId: run.periodId } }, select: { score: true, status: true, assessment: { select: { name: true, offering: { select: { subject: { select: { name: true } } } } } } }, orderBy: { assessment: { position: "asc" } } });
          return { id: `${run.id}-${enrollment.id}`, status: run.status, publishedAt: run.publishedAt, schoolClass: run.schoolClass, period: run.period, studentName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, matricule: enrollment.student.matricule, marks: marks.map((mark) => ({ subject: mark.assessment.offering.subject.name, assessment: mark.assessment.name, score: mark.score === null ? null : Number(mark.score), status: mark.status })) };
        }));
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
