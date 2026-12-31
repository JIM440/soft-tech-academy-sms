import { Body, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Patch, Post, Query, Req, UseGuards, BadRequestException } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../../prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { markValueSchema } from "@academy/contracts";
import { randomUUID, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { z } from "zod";
import { createHash } from "node:crypto";

const syncBatchSchema = z.object({ protocolVersion: z.literal(1), operations: z.array(z.object({ id: z.string().uuid(), value: markValueSchema })).min(1).max(50) });

const studentCreateSchema = z.object({
  givenName: z.string().trim().min(1).max(100),
  familyName: z.string().trim().min(1).max(100),
  gender: z.string().trim().min(1).max(20).optional(),
  customFields: z.object({ previousSchool: z.string().trim().max(100).optional(), birthDate: z.string().date().optional(), needsTransport: z.boolean().optional() }).strict().optional(),
  matricule: z.string().trim().min(1).max(50).optional(),
  sectionId: z.string().uuid(),
  classId: z.string().uuid(),
  academicYearId: z.string().uuid(),
});
const studentImportSchema = z.object({ dryRun: z.boolean().default(true), rows: z.array(z.unknown()).min(1).max(500) });
const studentUpdateSchema = z.object({ givenName: z.string().trim().min(1).max(100), familyName: z.string().trim().min(1).max(100), gender: z.string().trim().min(1).max(20).nullable().optional(), customFields: z.object({ previousSchool: z.string().trim().max(100).optional(), birthDate: z.string().date().optional(), needsTransport: z.boolean().optional() }).strict().optional() });
const enrollmentTransferSchema = z.object({ enrollmentId: z.string().uuid(), sectionId: z.string().uuid(), classId: z.string().uuid(), academicYearId: z.string().uuid() });
const lifecycleSchema = z.object({ action: z.enum(["ARCHIVE", "GRADUATE", "REPEAT"]), enrollmentId: z.string().uuid().optional(), sectionId: z.string().uuid().optional(), classId: z.string().uuid().optional(), academicYearId: z.string().uuid().optional() });
const staffCreateSchema = z.object({ fullName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(254), role: z.enum(["TEACHER", "EXAM_OFFICER", "BURSAR"]) });
const parentIssueSchema = z.object({ fullName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(254), studentId: z.string().uuid() });
const parentAccessUpdateSchema = z.object({ active: z.boolean().optional(), resultsEligible: z.boolean().optional() }).refine((value) => value.active !== undefined || value.resultsEligible !== undefined);

function pageParams(raw: Record<string, string | undefined>) {
  const page = Math.max(1, Math.min(100_000, Number.parseInt(raw.page ?? "1", 10) || 1));
  const pageSize = Math.max(1, Math.min(30, Number.parseInt(raw.pageSize ?? "20", 10) || 20));
  return { page, pageSize };
}
function contextParams(raw: Record<string, string | undefined>) {
  const parse = (key: "sectionId" | "classId" | "academicYearId") => {
    const value = raw[key]?.trim();
    if (!value) return undefined;
    const result = z.string().uuid().safeParse(value);
    if (!result.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_FILTER", message: `The ${key} filter must be a valid ID.` });
    return result.data;
  };
  const sectionId = parse("sectionId");
  const classId = parse("classId");
  const academicYearId = parse("academicYearId");
  return { ...(sectionId ? { sectionId } : {}), ...(classId ? { classId } : {}), ...(academicYearId ? { academicYearId } : {}) };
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
        const publishedResults = await tx.resultRun.count({ where: { tenantId: principal.tenantId, status: "PUBLISHED", schoolClass: { enrollments: { some: { status: "ACTIVE", student: { parentAccess: { some: { memberId: principal.memberId, active: true, resultsEligible: true } } } } } } } });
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
    const context = contextParams(raw);
    const query = (raw.query ?? "").trim().slice(0, 100);
    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const classIds = role === "TEACHER" ? (await tx.subjectOffering.findMany({
        where: { tenantId: principal.tenantId, teacherId: principal.memberId, active: true },
        select: { classId: true },
      })).map((item) => item.classId) : undefined;
      const where: Prisma.StudentWhereInput = {
        tenantId: principal.tenantId,
        lifecycleStatus: "ACTIVE",
        ...(query ? { OR: [
          { matricule: { contains: query, mode: "insensitive" } },
          { givenName: { contains: query, mode: "insensitive" } },
          { familyName: { contains: query, mode: "insensitive" } },
        ] } : {}),
        enrollments: { some: { tenantId: principal.tenantId, status: "ACTIVE", ...(classIds ? { classId: { in: classIds } } : {}), ...context } },
      };
      const [items, total] = await Promise.all([
        tx.student.findMany({
          where,
          select: { id: true, matricule: true, givenName: true, familyName: true, lifecycleStatus: true, customFields: role === "SCHOOL_ADMIN" || role === "PRINCIPAL" ? true : false, enrollments: { where: { tenantId: principal.tenantId, status: "ACTIVE", ...(classIds ? { classId: { in: classIds } } : {}), ...context }, take: 1, select: { id: true, sectionId: true, classId: true, academicYearId: true, schoolClass: { select: { id: true, name: true } }, academicYear: { select: { name: true } } } } },
          orderBy: [{ familyName: "asc" }, { givenName: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
        }), tx.student.count({ where }),
      ]);
      return { items: items.map((item) => ({ id: item.id, matricule: item.matricule, fullName: `${item.givenName} ${item.familyName}`, lifecycleStatus: item.lifecycleStatus, ...(role === "SCHOOL_ADMIN" || role === "PRINCIPAL" ? { customFields: item.customFields } : {}), enrollmentId: item.enrollments[0]?.id ?? null, sectionId: item.enrollments[0]?.sectionId ?? null, classId: item.enrollments[0]?.classId ?? null, academicYearId: item.enrollments[0]?.academicYearId ?? null, class: item.enrollments[0]?.schoolClass.name ?? null, academicYear: item.enrollments[0]?.academicYear.name ?? null })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: data.items, pagination: data.pagination };
  }

  @Get("students/export.csv")
  @ApiOperation({ summary: "Export active student records in this institution to CSV" })
  async exportStudents(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const rows = await this.prisma.withTenant(actor.tenantId, (tx) => tx.student.findMany({ where: { tenantId: actor.tenantId }, select: { matricule: true, givenName: true, familyName: true, customFields: true, enrollments: { where: { tenantId: actor.tenantId, status: "ACTIVE" }, take: 1, select: { sectionId: true, classId: true, academicYearId: true } } }, orderBy: [{ familyName: "asc" }, { givenName: "asc" }] }));
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const lines = ["matricule,givenName,familyName,sectionId,classId,academicYearId,previousSchool,birthDate,needsTransport", ...rows.map((row) => { const fields = row.customFields && typeof row.customFields === "object" ? row.customFields as Record<string, unknown> : {}; const enrollment = row.enrollments[0]; return [row.matricule, row.givenName, row.familyName, enrollment?.sectionId, enrollment?.classId, enrollment?.academicYearId, fields.previousSchool, fields.birthDate, fields.needsTransport].map(quote).join(","); })];
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_CSV_EXPORTED", targetType: "Student", targetId: actor.tenantId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { rowCount: rows.length } } }));
    return { data: { csv: lines.join("\r\n"), filename: "students.csv", rowCount: rows.length } };
  }

  @Post("students/import")
  @ApiOperation({ summary: "Validate or import student CSV rows with per-row issues" })
  async importStudents(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = studentImportSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT_IMPORT", issues: parsed.error.issues });
    const checked = await this.prisma.withTenant(actor.tenantId, async (tx) => {
      const issues: { row: number; message: string }[] = [];
      const valid: z.infer<typeof studentCreateSchema>[] = [];
      const seen = new Set<string>();
      for (const [index, rawRow] of parsed.data.rows.entries()) {
        const row = studentCreateSchema.safeParse(rawRow);
        if (!row.success) { issues.push({ row: index + 2, message: row.error.issues.map((item) => item.message).join("; ") }); continue; }
        const matricule = row.data.matricule?.toUpperCase();
        if (!matricule) { issues.push({ row: index + 2, message: "Matricule is required for import rows." }); continue; }
        if (matricule && (seen.has(matricule) || await tx.student.findFirst({ where: { tenantId: actor.tenantId, matricule: { equals: matricule, mode: "insensitive" } }, select: { id: true } }))) { issues.push({ row: index + 2, message: "Matricule already exists or is duplicated in this file." }); continue; }
        const [schoolClass, academicYear] = await Promise.all([tx.schoolClass.findFirst({ where: { id: row.data.classId, tenantId: actor.tenantId, sectionId: row.data.sectionId, active: true }, select: { id: true } }), tx.academicYear.findFirst({ where: { id: row.data.academicYearId, tenantId: actor.tenantId, sectionId: row.data.sectionId }, select: { id: true } })]);
        if (!schoolClass || !academicYear) { issues.push({ row: index + 2, message: "Class and academic year must belong to the selected section in this school." }); continue; }
        if (matricule) seen.add(matricule);
        valid.push(row.data);
      }
      return { issues, valid };
    });
    if (!parsed.data.dryRun && checked.issues.length === 0) {
      await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
        for (const input of checked.valid) {
          const student = await tx.student.create({ data: { tenantId: actor.tenantId, matricule: input.matricule!.toUpperCase(), givenName: input.givenName, familyName: input.familyName, ...(input.customFields ? { customFields: input.customFields } : {}) }, select: { id: true } });
          await tx.enrollment.create({ data: { tenantId: actor.tenantId, sectionId: input.sectionId, studentId: student.id, classId: input.classId, academicYearId: input.academicYearId } });
        }
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_CSV_IMPORTED", targetType: "Student", targetId: actor.tenantId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { rowCount: checked.valid.length } } });
      });
    }
    return { data: { dryRun: parsed.data.dryRun, validRows: checked.valid.length, importedRows: !parsed.data.dryRun && checked.issues.length === 0 ? checked.valid.length : 0, issues: checked.issues } };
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
        const student = await tx.student.create({ data: { tenantId: actor.tenantId, matricule: assignedMatricule, givenName: input.givenName, familyName: input.familyName, ...(input.gender ? { gender: input.gender } : {}), ...(input.customFields ? { customFields: input.customFields } : {}) }, select: { id: true, matricule: true, givenName: true, familyName: true, customFields: true } });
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
      const updated = await tx.student.update({ where: { id: studentId }, data: { givenName: parsed.data.givenName, familyName: parsed.data.familyName, ...(parsed.data.gender !== undefined ? { gender: parsed.data.gender } : {}), ...(parsed.data.customFields ? { customFields: parsed.data.customFields } : {}) }, select: { id: true, matricule: true, givenName: true, familyName: true, gender: true, customFields: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_PROFILE_UPDATED", targetType: "Student", targetId: studentId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { customFieldsUpdated: parsed.data.customFields !== undefined } } });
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

  @Post("students/:studentId/lifecycle")
  @ApiOperation({ summary: "Archive, graduate, or repeat a student while preserving enrollment history" })
  async studentLifecycle(@Req() request: SchoolRequest, @Param("studentId") studentId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = lifecycleSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT_LIFECYCLE", issues: parsed.error.issues });
    const input = parsed.data;
    if (input.action === "REPEAT" && (!input.enrollmentId || !input.sectionId || !input.classId || !input.academicYearId)) throw new BadRequestException({ code: "REPEAT_DESTINATION_REQUIRED" });
    if (input.action !== "REPEAT" && (input.sectionId || input.classId || input.academicYearId)) throw new BadRequestException({ code: "UNEXPECTED_LIFECYCLE_DESTINATION" });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const student = await tx.student.findFirst({ where: { id: studentId, tenantId: actor.tenantId, lifecycleStatus: "ACTIVE" }, select: { id: true } });
      if (!student) throw new NotFoundException({ code: "ACTIVE_STUDENT_NOT_FOUND" });
      if (input.action === "REPEAT") {
        const [current, schoolClass, academicYear] = await Promise.all([
          tx.enrollment.findFirst({ where: { id: input.enrollmentId!, tenantId: actor.tenantId, studentId, status: "ACTIVE" }, select: { id: true } }),
          tx.schoolClass.findFirst({ where: { id: input.classId!, tenantId: actor.tenantId, sectionId: input.sectionId!, active: true }, select: { id: true } }),
          tx.academicYear.findFirst({ where: { id: input.academicYearId!, tenantId: actor.tenantId, sectionId: input.sectionId! }, select: { id: true } }),
        ]);
        if (!current || !schoolClass || !academicYear) throw new ConflictException({ code: "REPEAT_SCOPE_INVALID" });
        await tx.enrollment.update({ where: { id: current.id }, data: { status: "INACTIVE", version: { increment: 1 } } });
        const next = await tx.enrollment.create({ data: { tenantId: actor.tenantId, sectionId: input.sectionId!, studentId, classId: schoolClass.id, academicYearId: academicYear.id }, select: { id: true } });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "STUDENT_REPEATED", targetType: "Student", targetId: studentId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { previousEnrollmentId: current.id, nextEnrollmentId: next.id, sectionId: input.sectionId, classId: schoolClass.id, academicYearId: academicYear.id } } });
        return { data: { lifecycleStatus: "ACTIVE", enrollmentId: next.id } };
      }
      const status = input.action === "ARCHIVE" ? "ARCHIVED" : "GRADUATED";
      await tx.enrollment.updateMany({ where: { tenantId: actor.tenantId, studentId, status: "ACTIVE" }, data: { status: "INACTIVE", version: { increment: 1 } } });
      await tx.student.update({ where: { id: studentId }, data: { lifecycleStatus: status } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: `STUDENT_${input.action}D`, targetType: "Student", targetId: studentId, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: { lifecycleStatus: status } };
    });
  }

  @Get("parents")
  @ApiOperation({ summary: "List parent accounts, child links, and result eligibility for this institution" })
  async parentAccessList(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const rows = await this.prisma.withTenant(actor.tenantId, (tx) => tx.parentStudentAccess.findMany({ where: { tenantId: actor.tenantId }, select: { id: true, active: true, resultsEligible: true, member: { select: { id: true, fullName: true, email: true, status: true } }, student: { select: { id: true, matricule: true, givenName: true, familyName: true } } }, orderBy: [{ member: { fullName: "asc" } }, { student: { familyName: "asc" } }] }));
    return { data: rows.map((row) => ({ id: row.id, active: row.active, resultsEligible: row.resultsEligible, parent: row.member, student: { id: row.student.id, matricule: row.student.matricule, fullName: `${row.student.givenName} ${row.student.familyName}` } })) };
  }

  @Post("parents/issue")
  @ApiOperation({ summary: "Issue or link a parent school account and return a one-time credential" })
  async issueParentAccess(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = parentIssueSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARENT_ACCESS", issues: parsed.error.issues });
    const email = parsed.data.email.trim().toLocaleLowerCase("en-US");
    const temporaryPassword = randomBytes(18).toString("base64url");
    const passwordHash = await argon2.hash(temporaryPassword);
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const student = await tx.student.findFirst({ where: { id: parsed.data.studentId, tenantId: actor.tenantId, lifecycleStatus: "ACTIVE" }, select: { id: true } });
      if (!student) throw new NotFoundException({ code: "STUDENT_NOT_AVAILABLE" });
      let member = await tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: actor.tenantId, normalizedEmail: email } }, select: { id: true, role: true } });
      if (member && member.role !== "PARENT") throw new ConflictException({ code: "EMAIL_ALREADY_USED" });
      if (member) {
        await tx.tenantMember.update({ where: { id: member.id }, data: { fullName: parsed.data.fullName, passwordHash, mustResetPassword: true, version: { increment: 1 }, status: "ACTIVE" } });
        await tx.authSession.updateMany({ where: { tenantId: actor.tenantId, memberId: member.id, revokedAt: null }, data: { revokedAt: new Date() } });
      } else {
        member = await tx.tenantMember.create({ data: { tenantId: actor.tenantId, fullName: parsed.data.fullName, email, normalizedEmail: email, passwordHash, role: "PARENT", mustResetPassword: true }, select: { id: true, role: true } });
      }
      await tx.parentStudentAccess.upsert({ where: { tenantId_memberId_studentId: { tenantId: actor.tenantId, memberId: member.id, studentId: student.id } }, create: { tenantId: actor.tenantId, memberId: member.id, studentId: student.id, active: true, resultsEligible: true }, update: { active: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "PARENT_ACCESS_ISSUED", targetType: "TenantMember", targetId: member.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { studentId: student.id } } });
      return { data: { parentId: member.id, temporaryPassword, mustResetPassword: true } };
    });
  }

  @Post("parents/:memberId/reset")
  @ApiOperation({ summary: "Reset a parent credential and revoke existing sessions" })
  async resetParentAccess(@Req() request: SchoolRequest, @Param("memberId") memberId: string) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const temporaryPassword = randomBytes(18).toString("base64url");
    const passwordHash = await argon2.hash(temporaryPassword);
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const changed = await tx.tenantMember.updateMany({ where: { id: memberId, tenantId: actor.tenantId, role: "PARENT" }, data: { passwordHash, mustResetPassword: true, version: { increment: 1 } } });
      if (changed.count !== 1) throw new NotFoundException({ code: "PARENT_NOT_FOUND" });
      await tx.authSession.updateMany({ where: { tenantId: actor.tenantId, memberId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "PARENT_CREDENTIAL_RESET", targetType: "TenantMember", targetId: memberId, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: { temporaryPassword, mustResetPassword: true } };
    });
  }

  @Patch("parents/access/:accessId")
  @ApiOperation({ summary: "Revoke or restore a child link and manage result eligibility separately" })
  async updateParentAccess(@Req() request: SchoolRequest, @Param("accessId") accessId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = parentAccessUpdateSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARENT_ACCESS_UPDATE", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const changed = await tx.parentStudentAccess.updateMany({ where: { id: accessId, tenantId: actor.tenantId }, data: { ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}), ...(parsed.data.resultsEligible !== undefined ? { resultsEligible: parsed.data.resultsEligible } : {}) } });
      if (changed.count !== 1) throw new NotFoundException({ code: "PARENT_ACCESS_NOT_FOUND" });
      const access = await tx.parentStudentAccess.findFirstOrThrow({ where: { id: accessId, tenantId: actor.tenantId }, select: { memberId: true, active: true, resultsEligible: true } });
      if (!access.active) await tx.authSession.updateMany({ where: { tenantId: actor.tenantId, memberId: access.memberId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "PARENT_ACCESS_UPDATED", targetType: "ParentStudentAccess", targetId: accessId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: parsed.data } });
      return { data: access };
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
    const context = contextParams(raw);
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const offerings = await tx.subjectOffering.findMany({ where: { tenantId: principal.tenantId, active: true, ...(role === "TEACHER" ? { teacherId: principal.memberId } : {}) }, select: { classId: true, subject: { select: { name: true } }, teacher: { select: { fullName: true } } } });
      const classIds = [...new Set(offerings.map((item) => item.classId))];
      const where: Prisma.SchoolClassWhereInput = { tenantId: principal.tenantId, active: true, ...(context.sectionId ? { sectionId: context.sectionId } : {}), ...(context.classId ? { id: context.classId } : {}), ...(context.academicYearId ? { enrollments: { some: { tenantId: principal.tenantId, status: "ACTIVE", academicYearId: context.academicYearId } } } : {}), ...(role === "TEACHER" ? { OR: [{ id: { in: classIds } }, { classTeacherId: principal.memberId }] } : {}) };
      const [items, total] = await Promise.all([
        tx.schoolClass.findMany({ where, select: { id: true, name: true, level: true, classTeacher: { select: { fullName: true } }, enrollments: { where: { tenantId: principal.tenantId, status: "ACTIVE", ...(context.academicYearId ? { academicYearId: context.academicYearId } : {}) }, select: { id: true } } }, orderBy: [{ position: "asc" }, { name: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.schoolClass.count({ where }),
      ]);
      return { items: items.map((item) => ({ id: item.id, name: item.name, level: item.level, classTeacher: item.classTeacher?.fullName ?? null, learnerCount: item.enrollments.length, subjects: [...new Set(offerings.filter((offering) => offering.classId === item.id).map((offering) => offering.subject.name))] })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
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
    const context = contextParams(raw);
    const result = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      const where: Prisma.SubjectOfferingWhereInput = { tenantId: principal.tenantId, active: true, ...(context.sectionId ? { sectionId: context.sectionId } : {}), ...(context.classId ? { classId: context.classId } : {}), ...(context.academicYearId ? { schoolClass: { enrollments: { some: { tenantId: principal.tenantId, status: "ACTIVE", academicYearId: context.academicYearId } } } } : {}), ...(role === "TEACHER" ? { teacherId: principal.memberId } : {}) };
      const [items, total] = await Promise.all([tx.subjectOffering.findMany({
        where,
        select: { id: true, coefficient: true, maxMark: true, schoolClass: { select: { id: true, name: true } }, subject: { select: { id: true, name: true } }, assessments: { where: { ...(context.academicYearId ? { period: { academicYearId: context.academicYearId } } : {}) }, select: { id: true, name: true, maxMark: true, period: { select: { id: true, name: true, academicYear: { select: { name: true } } } }, _count: { select: { marks: true } } }, orderBy: { position: "asc" } } },
        orderBy: [{ schoolClass: { position: "asc" } }, { subject: { name: "asc" } }], skip: (page - 1) * pageSize, take: pageSize,
      }), tx.subjectOffering.count({ where })]);
      return { items: items.map((item) => ({ id: item.id, classId: item.schoolClass.id, className: item.schoolClass.name, subjectId: item.subject.id, subjectName: item.subject.name, coefficient: Number(item.coefficient), maxMark: Number(item.maxMark), assessments: item.assessments.map((assessment) => ({ id: assessment.id, name: assessment.name, maxMark: Number(assessment.maxMark), periodId: assessment.period.id, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name, marksEntered: assessment._count.marks })) })), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: result.items, pagination: result.pagination };
  }

  @Get("assignments/completion")
  @ApiOperation({ summary: "Summarize mark completion and exceptions for authorized assessments" })
  async assignmentCompletion(@Req() request: SchoolRequest, @Query() raw: Record<string, string | undefined>) {
    const principal = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER"].includes(principal.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const { page, pageSize } = pageParams(raw);
    const context = contextParams(raw);
    return this.prisma.withTenant(principal.tenantId, async (tx) => {
      const offerings = await tx.subjectOffering.findMany({ where: { tenantId: principal.tenantId, active: true, ...(context.sectionId ? { sectionId: context.sectionId } : {}), ...(context.classId ? { classId: context.classId } : {}), ...(principal.role === "TEACHER" ? { teacherId: principal.memberId } : {}) }, select: { id: true, classId: true, sectionId: true, schoolClass: { select: { name: true } }, subject: { select: { name: true } }, assessments: { where: context.academicYearId ? { period: { academicYearId: context.academicYearId } } : {}, select: { id: true, name: true, maxMark: true, periodId: true, period: { select: { name: true, academicYearId: true, academicYear: { select: { name: true } } } } }, orderBy: [{ period: { academicYear: { startsOn: "desc" } } }, { position: "asc" }] } }, orderBy: [{ schoolClass: { position: "asc" } }, { subject: { name: "asc" } }] });
      const records = offerings.flatMap((offering) => offering.assessments.map((assessment) => ({ ...assessment, offeringId: offering.id, classId: offering.classId, sectionId: offering.sectionId, className: offering.schoolClass.name, subjectName: offering.subject.name })));
      const total = records.length;
      const selected = records.slice((page - 1) * pageSize, page * pageSize);
      const classIds = [...new Set(selected.map((item) => item.classId))];
      const yearIds = [...new Set(selected.map((item) => item.period.academicYearId))];
      const assessmentIds = selected.map((item) => item.id);
      const [enrollments, marks, runs, policies] = await Promise.all([
        tx.enrollment.findMany({ where: { tenantId: principal.tenantId, status: "ACTIVE", student: { lifecycleStatus: "ACTIVE" }, classId: { in: classIds }, academicYearId: { in: yearIds }, ...(context.sectionId ? { sectionId: context.sectionId } : {}) }, select: { id: true, classId: true, academicYearId: true, student: { select: { givenName: true, familyName: true, matricule: true } } } }),
        assessmentIds.length ? tx.mark.findMany({ where: { tenantId: principal.tenantId, assessmentId: { in: assessmentIds } }, select: { assessmentId: true, enrollmentId: true, score: true, competencyCode: true, status: true } }) : Promise.resolve([]),
        tx.resultRun.findMany({ where: { tenantId: principal.tenantId, periodId: { in: [...new Set(selected.map((item) => item.periodId))] }, classId: { in: classIds } }, select: { periodId: true, classId: true, status: true } }),
        tx.gradingPolicy.findMany({ where: { tenantId: principal.tenantId, sectionId: { in: [...new Set(selected.map((item) => item.sectionId).filter((id): id is string => id !== null))] } }, orderBy: { version: "desc" }, select: { sectionId: true, version: true, assessmentMode: true } }),
      ]);
      const latestPolicy = new Map<string, (typeof policies)[number]>();
      for (const policy of policies) if (!latestPolicy.has(policy.sectionId)) latestPolicy.set(policy.sectionId, policy);
      const details = selected.map((assessment) => {
        const roster = enrollments.filter((item) => item.classId === assessment.classId && item.academicYearId === assessment.period.academicYearId);
        const rosterById = new Map(roster.map((item) => [item.id, item]));
        const marksForAssessment = new Map(marks.filter((item) => item.assessmentId === assessment.id && rosterById.has(item.enrollmentId)).map((item) => [item.enrollmentId, item]));
        const missing = roster.filter((item) => !marksForAssessment.has(item.id) || marksForAssessment.get(item.id)?.status === "MISSING");
        const absentCount = [...marksForAssessment.values()].filter((item) => item.status === "ABSENT").length;
        const exemptCount = [...marksForAssessment.values()].filter((item) => item.status === "EXEMPT").length;
        const completedCount = roster.length - missing.length;
        return { id: assessment.id, name: assessment.name, classId: assessment.classId, className: assessment.className, subjectName: assessment.subjectName, sectionId: assessment.sectionId, periodId: assessment.periodId, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name, maxMark: Number(assessment.maxMark), expectedCount: roster.length, completedCount, missingCount: missing.length, absentCount, exemptCount, correctionPreview: missing.slice(0, 12).map((item) => ({ enrollmentId: item.id, fullName: `${item.student.givenName} ${item.student.familyName}`, matricule: item.student.matricule })), resultStatus: runs.find((run) => run.classId === assessment.classId && run.periodId === assessment.periodId)?.status ?? null, assessmentMode: latestPolicy.get(assessment.sectionId ?? "")?.assessmentMode ?? "NUMERIC", policyVersion: latestPolicy.get(assessment.sectionId ?? "")?.version ?? null };
      });
      return { data: details, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
  }

  @Get("assessments/:assessmentId/roster")
  @ApiOperation({ summary: "Get the authorized roster and current marks for one assigned assessment" })
  async assessmentRoster(@Req() request: SchoolRequest, @Param("assessmentId") assessmentId: string) {
    const principal = request.principal!;
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER"].includes(principal.role)) {
      throw new ForbiddenException({ code: "ROLE_FORBIDDEN", message: "Assessment rosters are not available to this role." });
    }
    return this.prisma.withTenant(principal.tenantId, async (tx) => {
      const assessment = await tx.assessment.findFirst({ where: { id: assessmentId, tenantId: principal.tenantId }, select: { id: true, maxMark: true, periodId: true, sectionId: true, offering: { select: { classId: true, teacherId: true, schoolClass: { select: { name: true } }, subject: { select: { name: true } } } }, period: { select: { name: true, academicYearId: true, academicYear: { select: { name: true } } } } } });
      if (!assessment) throw new ForbiddenException({ code: "ASSESSMENT_NOT_AVAILABLE", message: "This assessment is not available to your account." });
      if (principal.role === "TEACHER" && assessment.offering.teacherId !== principal.memberId) {
        throw new ForbiddenException({ code: "ASSIGNMENT_REVOKED", message: "This assessment is no longer assigned to your account." });
      }
      const run = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: principal.tenantId, periodId: assessment.periodId, classId: assessment.offering.classId } }, select: { status: true } });
      const policy = assessment.sectionId ? await tx.gradingPolicy.findFirst({ where: { tenantId: principal.tenantId, sectionId: assessment.sectionId }, orderBy: { version: "desc" }, select: { version: true, assessmentMode: true, config: true } }) : null;
      const enrollments = await tx.enrollment.findMany({
        where: { tenantId: principal.tenantId, classId: assessment.offering.classId, academicYearId: assessment.period.academicYearId, status: "ACTIVE" },
        select: { id: true, student: { select: { id: true, matricule: true, givenName: true, familyName: true } }, marks: { where: { assessmentId }, select: { score: true, competencyCode: true, status: true, version: true }, take: 1 } },
        orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }],
      });
        return { data: { assessment: { id: assessment.id, maxMark: Number(assessment.maxMark), className: assessment.offering.schoolClass.name, subjectName: assessment.offering.subject.name, periodName: assessment.period.name, academicYear: assessment.period.academicYear.name, assessmentMode: policy?.assessmentMode ?? "NUMERIC", policyVersion: policy?.version ?? null, gradingPolicy: policy?.config ?? null }, locked: Boolean(run && !["DRAFT", "RETURNED", "REOPENED"].includes(run.status)), students: enrollments.map((item) => ({ enrollmentId: item.id, studentId: item.student.id, matricule: item.student.matricule, fullName: `${item.student.givenName} ${item.student.familyName}`, score: item.marks[0]?.score === null || item.marks[0]?.score === undefined ? null : Number(item.marks[0].score), competencyCode: item.marks[0]?.competencyCode ?? null, status: item.marks[0]?.status ?? "MISSING", version: item.marks[0]?.version ?? 0 })) } };
    });
  }

  @Patch("marks")
  @ApiOperation({ summary: "Save one authorized mark against its expected version" })
  async saveMark(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const parsed = markValueSchema.extend({ operationId: z.string().uuid().optional() }).safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_MARK", issues: parsed.error.issues });
    const value = parsed.data;
    const operationId = value.operationId;
    const markValue = { assessmentId: value.assessmentId, enrollmentId: value.enrollmentId, score: value.score, competencyCode: value.competencyCode, status: value.status, expectedVersion: value.expectedVersion };
    const payloadHash = createHash("sha256").update(JSON.stringify(markValue)).digest("hex");
    const competencyCode = value.competencyCode?.trim() || null;
    if ((value.status === "SCORED") !== (value.score !== null || competencyCode !== null) || (value.score !== null && competencyCode !== null)) throw new BadRequestException({ code: "INVALID_MARK_STATUS", message: "A scored mark needs exactly one numeric score or competency level." });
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
        if (operationId) {
          const previous = await tx.syncOperation.findUnique({ where: { tenantId_operationId: { tenantId: principal.tenantId, operationId } }, select: { actorId: true, payloadHash: true, result: true } });
          if (previous) {
            if (previous.actorId !== principal.memberId) throw new ForbiddenException({ code: "SYNC_OPERATION_OWNER_MISMATCH" });
            if (previous.payloadHash !== payloadHash) throw new ConflictException({ code: "SYNC_OPERATION_REUSED", message: "This sync operation ID was already used for a different mark payload." });
            return previous.result as unknown as { score: number | null; competencyCode: string | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; version: number; updatedAt: Date };
          }
        }
        const policy = assessment.sectionId ? await tx.gradingPolicy.findFirst({ where: { tenantId: principal.tenantId, sectionId: assessment.sectionId }, orderBy: { version: "desc" }, select: { assessmentMode: true, config: true } }) : null;
        const config = policy?.config as { competencyLevels?: { code: string }[] } | undefined;
        if (value.status === "SCORED" && policy?.assessmentMode === "COMPETENCY" && !competencyCode) throw new ConflictException({ code: "COMPETENCY_MARK_REQUIRED", message: "Select a configured competency level for this section." });
        if (value.status === "SCORED" && policy?.assessmentMode === "NUMERIC" && competencyCode) throw new ConflictException({ code: "NUMERIC_MARK_REQUIRED", message: "This section accepts numeric marks only." });
        if (competencyCode && policy?.assessmentMode !== "COMPETENCY" && policy?.assessmentMode !== "MIXED") throw new ConflictException({ code: "COMPETENCY_MODE_DISABLED", message: "This section does not accept competency marks." });
        if (competencyCode && !config?.competencyLevels?.some((level) => level.code === competencyCode)) throw new BadRequestException({ code: "COMPETENCY_LEVEL_UNKNOWN", message: "Choose a competency level from this section's configured scale." });
        if (value.score !== null && value.score > Number(assessment.maxMark)) throw new BadRequestException({ code: "MARK_OVER_MAXIMUM", message: "The score is above the assessment maximum." });
        const run = await tx.resultRun.findUnique({ where: { tenantId_periodId_classId: { tenantId: principal.tenantId, periodId: assessment.periodId, classId: assessment.offering.classId } }, select: { status: true, sectionId: true } });
        if (run && run.sectionId !== assessment.sectionId) throw new ConflictException({ code: "MARK_SECTION_MISMATCH", message: "This result run is not mapped to the assessment section." });
        if (run && !["DRAFT", "RETURNED", "REOPENED"].includes(run.status)) throw new ConflictException({ code: "RESULT_LOCKED", message: "This result run is locked. The mark was not changed." });
        const where = { tenantId_assessmentId_enrollmentId: { tenantId: principal.tenantId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId } };
        const current = await tx.mark.findUnique({ where, select: { id: true, version: true, score: true, status: true } });
        if ((current?.version ?? 0) !== value.expectedVersion) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        if (current) {
          const changed = await tx.mark.updateMany({ where: { id: current.id, tenantId: principal.tenantId, version: value.expectedVersion }, data: { score: value.score, competencyCode, status: value.status, version: { increment: 1 }, updatedBy: principal.memberId } });
          if (changed.count !== 1) throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark changed on another device. Reload it before saving." });
        } else {
          await tx.mark.create({ data: { tenantId: principal.tenantId, sectionId: assessment.sectionId, assessmentId: value.assessmentId, enrollmentId: value.enrollmentId, score: value.score, competencyCode, status: value.status, version: 1, updatedBy: principal.memberId } });
        }
        const saved = await tx.mark.findUniqueOrThrow({ where, select: { score: true, competencyCode: true, status: true, version: true, updatedAt: true } });
        const result = { score: saved.score === null ? null : Number(saved.score), competencyCode: saved.competencyCode, status: saved.status, version: saved.version, updatedAt: saved.updatedAt };
        if (operationId) await tx.syncOperation.create({ data: { tenantId: principal.tenantId, operationId, actorId: principal.memberId, payloadHash, result } });
        return result;
      });
      return { data: saved };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        if (operationId) {
          const previous = await this.prisma.withTenant(principal.tenantId, (tx) => tx.syncOperation.findUnique({ where: { tenantId_operationId: { tenantId: principal.tenantId, operationId } }, select: { actorId: true, payloadHash: true, result: true } }));
          if (previous?.actorId === principal.memberId && previous.payloadHash === payloadHash) return { data: previous.result };
        }
        throw new ConflictException({ code: "VERSION_CONFLICT", message: "This mark was saved from another device. Reload it before saving." });
      }
      throw error;
    }
  }

  @Post("marks/sync")
  @ApiOperation({ summary: "Idempotently synchronize a bounded batch of offline mark drafts" })
  async syncMarks(@Req() request: SchoolRequest, @Body() raw: unknown) {
    if (!["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(request.principal!.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = syncBatchSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SYNC_BATCH", issues: parsed.error.issues });
    const results = [];
    for (const operation of parsed.data.operations) {
      try {
        const result = await this.saveMark(request, { ...operation.value, operationId: operation.id });
        results.push({ id: operation.id, state: "applied", data: result.data });
      } catch (error) {
        const status = error && typeof error === "object" && "getStatus" in error && typeof error.getStatus === "function" ? error.getStatus() : 500;
        const response = error && typeof error === "object" && "getResponse" in error && typeof error.getResponse === "function" ? error.getResponse() : null;
        const detail = response && typeof response === "object" ? response as { code?: string; message?: string | string[] } : {};
        results.push({ id: operation.id, state: status === 409 ? "conflict" : "rejected", code: detail.code ?? "SYNC_OPERATION_FAILED", message: Array.isArray(detail.message) ? detail.message.join("; ") : detail.message ?? "This draft could not be synchronized." });
      }
    }
    return { data: { protocolVersion: 1, results } };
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
    const context = contextParams(raw);
    const status = role === "PARENT" ? "PUBLISHED" : undefined;
    const data = await this.prisma.withTenant(principal.tenantId, async (tx) => {
      if (role === "PARENT") {
        const children = await tx.parentStudentAccess.findMany({ where: { tenantId: principal.tenantId, memberId: principal.memberId, active: true, resultsEligible: true }, select: { studentId: true } });
        const enrollments = await tx.enrollment.findMany({ where: { tenantId: principal.tenantId, status: "ACTIVE", studentId: { in: children.map((child) => child.studentId) }, ...context }, select: { id: true, sectionId: true, student: { select: { id: true, givenName: true, familyName: true, matricule: true } }, schoolClass: { select: { id: true, name: true } } } });
        const linkedSectionIds = [...new Set(enrollments.map((enrollment) => enrollment.sectionId).filter((id): id is string => id !== null))];
        const runWhere: Prisma.ResultRunWhereInput = { tenantId: principal.tenantId, status: "PUBLISHED", classId: { in: [...new Set(enrollments.map((enrollment) => enrollment.schoolClass.id))] }, sectionId: { in: linkedSectionIds }, ...(context.academicYearId ? { period: { academicYearId: context.academicYearId } } : {}) };
        const [runs, total] = await Promise.all([
          tx.resultRun.findMany({ where: runWhere, select: { id: true, sectionId: true, status: true, publishedAt: true, periodId: true, classId: true, schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } }, snapshots: { orderBy: { version: "desc" }, take: 1, select: { sectionId: true, payload: true } } }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
          tx.resultRun.count({ where: runWhere }),
        ]);
        const entries = runs.flatMap((run) => enrollments.filter((item) => item.schoolClass.id === run.classId && item.sectionId === run.sectionId).map((enrollment) => ({ run, enrollment })));
        const items = entries.flatMap(({ run, enrollment }) => {
          const snapshot = run.snapshots[0]?.payload as { learners?: { studentId: string; summary?: unknown; marks: { assessmentId: string; score: number | null; competencyCode?: string | null; status: string }[] }[]; assessments?: { id: string; name: string; subject: { name: string } }[] } | undefined;
          const learner = snapshot?.learners?.find((item) => item.studentId === enrollment.student.id);
          if (!learner || !snapshot?.assessments || run.snapshots[0]?.sectionId !== run.sectionId) return [];
          const summary = learner.summary as { overallPercent?: number | null; overallGrade?: string | null; passedSubjects?: number; assessedSubjects?: number; promotionEligible?: boolean; honourRoll?: boolean; comments?: { en: string | null; fr: string | null } } | undefined;
          return [{ id: `${run.id}-${enrollment.id}`, resultRunId: run.id, sectionId: run.sectionId, status: run.status, publishedAt: run.publishedAt, schoolClass: run.schoolClass, period: run.period, studentName: `${enrollment.student.givenName} ${enrollment.student.familyName}`, matricule: enrollment.student.matricule, summary: summary ? { overallPercent: summary.overallPercent ?? null, overallGrade: summary.overallGrade ?? null, passedSubjects: summary.passedSubjects ?? 0, assessedSubjects: summary.assessedSubjects ?? 0, promotionEligible: summary.promotionEligible ?? false, honourRoll: summary.honourRoll ?? false, comments: summary.comments ?? { en: null, fr: null } } : null, marks: learner.marks.map((mark) => { const assessment = snapshot.assessments!.find((item) => item.id === mark.assessmentId); return { subject: assessment?.subject.name ?? "Subject", assessment: assessment?.name ?? "Assessment", score: mark.score, competencyCode: mark.competencyCode ?? null, status: mark.status }; }) }];
        });
        return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
      }
      const classIds = role === "TEACHER" ? (await tx.subjectOffering.findMany({ where: { tenantId: principal.tenantId, teacherId: principal.memberId, active: true }, select: { classId: true } })).map((item) => item.classId) : undefined;
      const where: Prisma.ResultRunWhereInput = { tenantId: principal.tenantId, ...(status ? { status } : {}), ...(context.sectionId ? { sectionId: context.sectionId } : {}), ...(context.academicYearId ? { period: { academicYearId: context.academicYearId } } : {}), AND: [...(classIds ? [{ classId: { in: classIds } }] : []), ...(context.classId ? [{ classId: context.classId }] : [])] };
      const [items, total] = await Promise.all([
        tx.resultRun.findMany({ where, select: { id: true, sectionId: true, status: true, version: true, submittedAt: true, approvedAt: true, publishedAt: true, schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } }, snapshots: { orderBy: { version: "desc" }, take: 1, select: { sectionId: true, payload: true } } }, orderBy: [{ submittedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
        tx.resultRun.count({ where }),
      ]);
      const resultItems = items.map((run) => {
        const snapshot = run.snapshots[0]?.payload as { classStatistics?: unknown; learners?: { studentId: string; matricule: string; fullName: string; summary?: { overallPercent: number | null; overallGrade: string | null; passedSubjects: number; assessedSubjects: number; promotionEligible: boolean; rank: number | null; honourRoll?: boolean; comments?: { en: string | null; fr: string | null }; subjects: { code: string; name: string; averagePercent: number; grade: string | null; passed: boolean }[] } | null }[] } | undefined;
        const canReadMastersheet = role !== "TEACHER" && run.snapshots[0]?.sectionId === run.sectionId;
        return { id: run.id, sectionId: run.sectionId, status: run.status, version: run.version, submittedAt: run.submittedAt, approvedAt: run.approvedAt, publishedAt: run.publishedAt, schoolClass: run.schoolClass, period: run.period, classStatistics: canReadMastersheet ? snapshot?.classStatistics ?? null : null, learnerSummaries: canReadMastersheet ? (snapshot?.learners ?? []).map((learner) => ({ matricule: learner.matricule, fullName: learner.fullName, ...(learner.summary ?? { overallPercent: null, overallGrade: null, passedSubjects: 0, assessedSubjects: 0, promotionEligible: false, rank: null, subjects: [] }) })) : [] };
      });
      return { items: resultItems, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    });
    return { data: data.items, pagination: data.pagination };
  }
}
