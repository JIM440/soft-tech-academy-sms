import { Body, BadRequestException, ConflictException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "./prisma.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "./auth.guard.js";

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  educationLevel: z.enum(["PRIMARY", "SECONDARY"]),
  subsystem: z.enum(["ANGLOPHONE", "FRANCOPHONE"]),
  defaultDocumentLanguage: z.enum(["en", "fr"]),
});
const assignmentSchema = z.object({
  targetType: z.enum(["AcademicYear", "SchoolClass", "Subject", "SubjectOffering", "AcademicPeriod", "Enrollment", "Assessment", "ResultRun", "ResultSnapshot", "Mark"]),
  targetId: z.string().uuid(),
});
const noteSchema = z.object({ note: z.string().trim().min(5).max(500) });
const classSchema = z.object({ name: z.string().trim().min(1).max(80), level: z.string().trim().min(1).max(32), position: z.number().int().min(0).max(10000).default(0) });
const yearSchema = z.object({ name: z.string().trim().min(4).max(32), startsOn: z.string().date(), endsOn: z.string().date(), active: z.boolean().default(false) }).refine((value) => value.startsOn < value.endsOn, { message: "Academic year end must follow its start date.", path: ["endsOn"] });
const subjectSchema = z.object({ code: z.string().trim().min(1).max(32), name: z.string().trim().min(1).max(120) });
const periodSchema = z.object({ academicYearId: z.string().uuid(), name: z.string().trim().min(1).max(80), kind: z.enum(["SEQUENCE", "TERM", "SEMESTER", "ANNUAL", "CUSTOM"]), position: z.number().int().min(0).max(10000).default(0) });
const offeringSchema = z.object({ classId: z.string().uuid(), subjectId: z.string().uuid(), teacherId: z.string().uuid().optional(), coefficient: z.number().positive().max(9999), maxMark: z.number().positive().max(99999).default(20) });
const assessmentSchema = z.object({ periodId: z.string().uuid(), offeringId: z.string().uuid(), name: z.string().trim().min(1).max(120), maxMark: z.number().positive().max(99999), weight: z.number().positive().max(99999).default(1), position: z.number().int().min(0).max(10000).default(0) });
const admins = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-academic-sections")
@Controller("v1/academic/sections")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class AcademicSectionsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: "List sections and unresolved legacy academic mappings for this school" })
  async list(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => {
      const [tenant, sections, reviews] = await Promise.all([
        tx.tenant.findUnique({ where: { id: actor.tenantId }, select: { academicSetupReviewRequired: true } }),
        tx.academicSection.findMany({ where: { tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true, name: true, educationLevel: true, subsystem: true, defaultDocumentLanguage: true, configurationReviewed: true }, orderBy: { name: "asc" } }),
        tx.academicSectionBackfillReview.findMany({ where: { tenantId: actor.tenantId, state: "PENDING" }, select: { id: true, targetType: true, targetId: true, createdAt: true }, orderBy: [{ targetType: "asc" }, { createdAt: "asc" }], take: 500 }),
      ]);
      return { data: { academicSetupReviewRequired: tenant?.academicSetupReviewRequired ?? true, sections, pendingBackfill: reviews } };
    });
  }

  @Get(":sectionId/structure")
  @ApiOperation({ summary: "List academic records scoped to one section" })
  async structure(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      const [classes, academicYears, subjects, offerings, periods, assessments] = await Promise.all([
        tx.schoolClass.findMany({ where: { tenantId: actor.tenantId, sectionId, active: true }, select: { id: true, name: true, level: true } }),
        tx.academicYear.findMany({ where: { tenantId: actor.tenantId, sectionId }, select: { id: true, name: true, active: true, startsOn: true, endsOn: true }, orderBy: [{ active: "desc" }, { startsOn: "desc" }] }),
        tx.subject.findMany({ where: { tenantId: actor.tenantId, sectionId, active: true }, select: { id: true, code: true, name: true } }),
        tx.subjectOffering.findMany({ where: { tenantId: actor.tenantId, sectionId, active: true }, select: { id: true, classId: true, subjectId: true, coefficient: true, maxMark: true, teacher: { select: { fullName: true } }, schoolClass: { select: { name: true } }, subject: { select: { name: true } } } }),
        tx.academicPeriod.findMany({ where: { tenantId: actor.tenantId, sectionId }, select: { id: true, name: true, kind: true, academicYearId: true, academicYear: { select: { name: true } } }, orderBy: [{ academicYear: { startsOn: "desc" } }, { position: "asc" }] }),
        tx.assessment.findMany({ where: { tenantId: actor.tenantId, sectionId }, select: { id: true, name: true, periodId: true, offeringId: true, maxMark: true, weight: true } }),
      ]);
      return { data: { classes, academicYears, subjects, offerings: offerings.map((item) => ({ ...item, coefficient: Number(item.coefficient), maxMark: Number(item.maxMark) })), periods, assessments: assessments.map((item) => ({ ...item, maxMark: Number(item.maxMark), weight: Number(item.weight) })) } };
    });
  }

  @Post()
  @ApiOperation({ summary: "Create a primary or secondary Anglophone or Francophone academic section" })
  async create(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = createSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SECTION", issues: parsed.error.issues });
    try {
      const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
        const section = await tx.academicSection.create({ data: { tenantId: actor.tenantId, ...parsed.data }, select: { id: true, name: true, educationLevel: true, subsystem: true, state: true, defaultDocumentLanguage: true, configurationReviewed: true } });
        const remaining = await tx.academicSectionBackfillReview.count({ where: { tenantId: actor.tenantId, state: "PENDING" } });
        if (remaining === 0) await tx.tenant.update({ where: { id: actor.tenantId }, data: { academicSetupReviewRequired: false } });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ACADEMIC_SECTION_CREATED", targetType: "AcademicSection", targetId: section.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { educationLevel: section.educationLevel, subsystem: section.subsystem } } });
        return section;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SECTION_NAME_ALREADY_USED", message: "A section with this name already exists in the institution." });
      throw error;
    }
  }

  @Post(":sectionId/classes")
  @ApiOperation({ summary: "Create a section-scoped class" })
  async createClass(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = classSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CLASS", issues: parsed.error.issues });
    const section = await this.prisma.withTenant(actor.tenantId, (tx) => tx.academicSection.findFirst({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } }));
    if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
    try { const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => { const record = await tx.schoolClass.create({ data: { tenantId: actor.tenantId, sectionId, ...parsed.data }, select: { id: true, name: true, level: true, sectionId: true } }); await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SCHOOL_CLASS_CREATED", targetType: "SchoolClass", targetId: record.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId } } }); return record; }); return { data }; }
    catch (error) { if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "CLASS_NAME_ALREADY_USED" }); throw error; }
  }

  @Post(":sectionId/years")
  @ApiOperation({ summary: "Create a section-scoped academic year" })
  async createYear(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = yearSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_YEAR", issues: parsed.error.issues });
    try { const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => { const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } }); if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" }); if (parsed.data.active) await tx.academicYear.updateMany({ where: { tenantId: actor.tenantId, sectionId, active: true }, data: { active: false } }); const record = await tx.academicYear.create({ data: { tenantId: actor.tenantId, sectionId, name: parsed.data.name, startsOn: new Date(parsed.data.startsOn), endsOn: new Date(parsed.data.endsOn), active: parsed.data.active }, select: { id: true, name: true, startsOn: true, endsOn: true, active: true, sectionId: true } }); await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ACADEMIC_YEAR_CREATED", targetType: "AcademicYear", targetId: record.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId, active: record.active } } }); return record; }); return { data }; }
    catch (error) { if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "ACADEMIC_YEAR_NAME_ALREADY_USED" }); throw error; }
  }

  @Post(":sectionId/subjects")
  @ApiOperation({ summary: "Create a section-scoped subject" })
  async createSubject(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = subjectSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBJECT", issues: parsed.error.issues });
    try { const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => { const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } }); if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" }); const record = await tx.subject.create({ data: { tenantId: actor.tenantId, sectionId, code: parsed.data.code.toUpperCase(), name: parsed.data.name }, select: { id: true, code: true, name: true, sectionId: true } }); await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SUBJECT_CREATED", targetType: "Subject", targetId: record.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId, code: record.code } } }); return record; }); return { data }; }
    catch (error) { if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SUBJECT_CODE_ALREADY_USED" }); throw error; }
  }

  @Post(":sectionId/periods")
  @ApiOperation({ summary: "Create a section-scoped academic period" })
  async createPeriod(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = periodSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_PERIOD", issues: parsed.error.issues });
    const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const year = await tx.academicYear.findFirst({ where: { id: parsed.data.academicYearId, tenantId: actor.tenantId, sectionId }, select: { id: true } });
      if (!year) throw new ConflictException({ code: "PERIOD_YEAR_SECTION_MISMATCH" });
      const period = await tx.academicPeriod.create({ data: { tenantId: actor.tenantId, sectionId, academicYearId: year.id, name: parsed.data.name, kind: parsed.data.kind, position: parsed.data.position }, select: { id: true, name: true, kind: true, academicYearId: true, sectionId: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ACADEMIC_PERIOD_CREATED", targetType: "AcademicPeriod", targetId: period.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId, academicYearId: year.id } } });
      return period;
    });
    return { data };
  }

  @Post(":sectionId/offerings")
  @ApiOperation({ summary: "Create a subject offering within a section and class" })
  async createOffering(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = offeringSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBJECT_OFFERING", issues: parsed.error.issues });
    try {
      const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
        const [schoolClass, subject, teacher] = await Promise.all([
          tx.schoolClass.findFirst({ where: { id: parsed.data.classId, tenantId: actor.tenantId, sectionId, active: true }, select: { id: true } }),
          tx.subject.findFirst({ where: { id: parsed.data.subjectId, tenantId: actor.tenantId, sectionId, active: true }, select: { id: true } }),
          parsed.data.teacherId ? tx.tenantMember.findFirst({ where: { id: parsed.data.teacherId, tenantId: actor.tenantId, status: "ACTIVE", role: "TEACHER" }, select: { id: true } }) : Promise.resolve(null),
        ]);
        if (!schoolClass || !subject || (parsed.data.teacherId && !teacher)) throw new ConflictException({ code: "OFFERING_SECTION_MISMATCH", message: "Choose a class, subject, and active teacher in the same school section." });
        const offering = await tx.subjectOffering.create({ data: { tenantId: actor.tenantId, sectionId, classId: schoolClass.id, subjectId: subject.id, teacherId: teacher?.id ?? null, coefficient: parsed.data.coefficient, maxMark: parsed.data.maxMark }, select: { id: true, sectionId: true, classId: true, subjectId: true, teacherId: true, coefficient: true, maxMark: true } });
        await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "SUBJECT_OFFERING_CREATED", targetType: "SubjectOffering", targetId: offering.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId, classId: schoolClass.id, subjectId: subject.id, teacherId: teacher?.id ?? null } } });
        return offering;
      });
      return { data };
    } catch (error) { if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "OFFERING_ALREADY_EXISTS" }); throw error; }
  }

  @Post(":sectionId/assessments")
  @ApiOperation({ summary: "Create an assessment linked to a section period and offering" })
  async createAssessment(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = assessmentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ASSESSMENT", issues: parsed.error.issues });
    const data = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const [period, offering] = await Promise.all([
        tx.academicPeriod.findFirst({ where: { id: parsed.data.periodId, tenantId: actor.tenantId, sectionId }, select: { id: true } }),
        tx.subjectOffering.findFirst({ where: { id: parsed.data.offeringId, tenantId: actor.tenantId, sectionId, active: true }, select: { id: true } }),
      ]);
      if (!period || !offering) throw new ConflictException({ code: "ASSESSMENT_SECTION_MISMATCH" });
      const assessment = await tx.assessment.create({ data: { tenantId: actor.tenantId, sectionId, periodId: period.id, offeringId: offering.id, name: parsed.data.name, maxMark: parsed.data.maxMark, weight: parsed.data.weight, position: parsed.data.position }, select: { id: true, sectionId: true, periodId: true, offeringId: true, name: true, maxMark: true, weight: true } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ASSESSMENT_CREATED", targetType: "Assessment", targetId: assessment.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId, periodId: period.id, offeringId: offering.id } } });
      return assessment;
    });
    return { data };
  }

  @Patch(":sectionId/assign")
  @ApiOperation({ summary: "Explicitly assign one legacy academic record to a reviewed section" })
  async assign(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = assignmentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SECTION_MAPPING", issues: parsed.error.issues });
    const { targetType, targetId } = parsed.data;
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      let count = 0;
      if (targetType === "SchoolClass") {
        count = (await tx.schoolClass.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "AcademicYear") {
        count = (await tx.academicYear.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "Subject") {
        count = (await tx.subject.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "SubjectOffering") {
        const offering = await tx.subjectOffering.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, subject: { select: { sectionId: true } } } });
        if (!offering || offering.schoolClass.sectionId !== sectionId || offering.subject.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and subject to this section before mapping the offering." });
        count = (await tx.subjectOffering.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "AcademicPeriod") {
        const period = await tx.academicPeriod.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { academicYear: { select: { sectionId: true } } } });
        if (!period || period.academicYear.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked academic year to this section first." });
        count = (await tx.academicPeriod.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "Enrollment") {
        const enrollment = await tx.enrollment.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, academicYear: { select: { sectionId: true } } } });
        if (!enrollment || enrollment.schoolClass.sectionId !== sectionId || enrollment.academicYear.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and academic year to this section first." });
        count = (await tx.enrollment.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "ResultRun") {
        const run = await tx.resultRun.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, period: { select: { sectionId: true } } } });
        if (!run || run.schoolClass.sectionId !== sectionId || run.period.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and period to this section first." });
        count = (await tx.resultRun.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "ResultSnapshot") {
        const snapshot = await tx.resultSnapshot.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { resultRun: { select: { sectionId: true } } } });
        if (!snapshot || snapshot.resultRun.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked result run to this section first." });
        count = (await tx.resultSnapshot.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "Mark") {
        const mark = await tx.mark.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { assessment: { select: { sectionId: true } }, enrollment: { select: { sectionId: true } } } });
        if (!mark || mark.assessment.sectionId !== sectionId || mark.enrollment.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked assessment and enrollment to this section first." });
        count = (await tx.mark.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      } else {
        const assessment = await tx.assessment.findFirst({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, select: { period: { select: { sectionId: true } }, offering: { select: { sectionId: true } } } });
        if (!assessment || assessment.period.sectionId !== sectionId || assessment.offering.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked period and subject offering to this section first." });
        count = (await tx.assessment.updateMany({ where: { id: targetId, tenantId: actor.tenantId, sectionId: null }, data: { sectionId } })).count;
      }
      if (count !== 1) throw new ConflictException({ code: "RECORD_ALREADY_MAPPED", message: "This record is unavailable or already assigned to a section." });
      await tx.academicSectionBackfillReview.updateMany({ where: { tenantId: actor.tenantId, targetType, targetId, state: "PENDING" }, data: { state: "RESOLVED", resolvedBy: actor.memberId, resolvedAt: new Date(), note: "Assigned to section " + sectionId } });
      const remaining = await tx.academicSectionBackfillReview.count({ where: { tenantId: actor.tenantId, state: "PENDING" } });
      await tx.tenant.update({ where: { id: actor.tenantId }, data: { academicSetupReviewRequired: remaining > 0 } });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ACADEMIC_SECTION_MAPPING_RESOLVED", targetType, targetId, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId } } });
      return { data: { targetType, targetId, sectionId, remainingReviewCount: remaining } };
    });
  }

  @Post(":sectionId/review-configuration")
  @ApiOperation({ summary: "Record local review of a section configuration" })
  async reviewConfiguration(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = noteSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "REVIEW_NOTE_REQUIRED", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => {
      const section = await tx.academicSection.updateMany({ where: { id: sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, data: { configurationReviewed: true } });
      if (section.count !== 1) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "ACADEMIC_SECTION_CONFIGURATION_REVIEWED", targetType: "AcademicSection", targetId: sectionId, reason: parsed.data.note, requestId: request.headers["x-request-id"] ?? "not-provided" } });
      return { data: { sectionId, configurationReviewed: true } };
    });
  }
}
