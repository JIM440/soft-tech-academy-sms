import { Body, BadRequestException, Controller, ForbiddenException, Get, Inject, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";
import { AcademicSectionsService } from "./academic-sections.service.js";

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
const offeringAssignmentSchema = z.object({ teacherId: z.string().uuid().nullable() });
const classTeacherSchema = z.object({ teacherId: z.string().uuid().nullable() });
const gradingPolicySchema = z.object({
  assessmentMode: z.enum(["NUMERIC", "COMPETENCY", "MIXED"]),
  passingPercent: z.number().min(0).max(100),
  promotionPassPercent: z.number().min(0).max(100),
  gradeBands: z.array(z.object({ label: z.string().trim().min(1).max(24), minimumPercent: z.number().min(0).max(100) })).min(2).max(12),
  competencyLevels: z.array(z.object({ code: z.string().trim().min(1).max(24), label: z.string().trim().min(1).max(80), rank: z.number().int().min(1).max(20), percentValue: z.number().min(0).max(100) })).min(2).max(12),
  honourRoll: z.object({ enabled: z.boolean(), minimumPercent: z.number().min(0).max(100), minimumRank: z.number().int().min(1).max(500).nullable(), requiresPromotionEligibility: z.boolean() }).default({ enabled: false, minimumPercent: 80, minimumRank: null, requiresPromotionEligibility: false }),
}).superRefine((value, context) => {
  const bands = [...value.gradeBands].sort((a, b) => b.minimumPercent - a.minimumPercent);
  if (bands.at(-1)?.minimumPercent !== 0) context.addIssue({ code: z.ZodIssueCode.custom, path: ["gradeBands"], message: "Grade bands must include a 0 percent floor." });
  if (new Set(bands.map((band) => band.minimumPercent)).size !== bands.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ["gradeBands"], message: "Grade band thresholds must be unique." });
  if (new Set(value.competencyLevels.map((level) => level.code.toLowerCase())).size !== value.competencyLevels.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ["competencyLevels"], message: "Competency codes must be unique." });
  const levels = [...value.competencyLevels].sort((a, b) => a.rank - b.rank);
  if (new Set(levels.map((level) => level.rank)).size !== levels.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ["competencyLevels"], message: "Competency ranks must be unique." });
  if (levels.some((level, index) => index > 0 && level.percentValue < levels[index - 1]!.percentValue)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["competencyLevels"], message: "Competency percentage values must rise with their ranks." });
});
const assessmentSchema = z.object({ periodId: z.string().uuid(), offeringId: z.string().uuid(), name: z.string().trim().min(1).max(120), maxMark: z.number().positive().max(99999), weight: z.number().positive().max(99999).default(1), position: z.number().int().min(0).max(10000).default(0) });
const admins = ["SCHOOL_ADMIN", "PRINCIPAL"];

@ApiTags("school-academic-sections")
@Controller("v1/academic/sections")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class AcademicSectionsController {
  constructor(@Inject(AcademicSectionsService) private readonly sectionsService: AcademicSectionsService) {}

  @Get()
  @ApiOperation({ summary: "List sections and unresolved legacy academic mappings for this school" })
  async list(@Req() request: SchoolRequest) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.sectionsService.list(actor.tenantId);
  }

  @Get(":sectionId/structure")
  @ApiOperation({ summary: "List academic records scoped to one section" })
  async structure(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.sectionsService.structure(actor.tenantId, sectionId);
  }

  @Post()
  @ApiOperation({ summary: "Create a primary or secondary Anglophone or Francophone academic section" })
  async create(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = createSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SECTION", issues: parsed.error.issues });
    return this.sectionsService.createSection(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", parsed.data);
  }

  @Post(":sectionId/grading-policies")
  @ApiOperation({ summary: "Create an immutable version of a section grading and promotion policy" })
  async createGradingPolicy(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = gradingPolicySchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_GRADING_POLICY", issues: parsed.error.issues });
    if (parsed.data.assessmentMode === "NUMERIC" && parsed.data.gradeBands.length < 2) throw new BadRequestException({ code: "NUMERIC_BANDS_REQUIRED" });
    if (parsed.data.assessmentMode === "COMPETENCY" && parsed.data.competencyLevels.length < 2) throw new BadRequestException({ code: "COMPETENCY_LEVELS_REQUIRED" });
    return this.sectionsService.createGradingPolicy(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/comments")
  @ApiOperation({ summary: "Create or update a section-scoped bilingual academic comment" })
  async saveAcademicComment(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = z.object({ code: z.string().trim().min(2).max(40), language: z.enum(["en", "fr"]), minimumPercent: z.number().min(0).max(100), maximumPercent: z.number().min(0).max(100), text: z.string().trim().min(3).max(1000), active: z.boolean().default(true) }).refine((value) => value.maximumPercent >= value.minimumPercent, { path: ["maximumPercent"], message: "Maximum percentage must be at least the minimum." }).safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_COMMENT", issues: parsed.error.issues });
    return this.sectionsService.saveAcademicComment(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/classes")
  @ApiOperation({ summary: "Create a section-scoped class" })
  async createClass(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = classSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CLASS", issues: parsed.error.issues });
    return this.sectionsService.createClass(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/years")
  @ApiOperation({ summary: "Create a section-scoped academic year" })
  async createYear(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = yearSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_YEAR", issues: parsed.error.issues });
    return this.sectionsService.createYear(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/subjects")
  @ApiOperation({ summary: "Create a section-scoped subject" })
  async createSubject(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = subjectSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBJECT", issues: parsed.error.issues });
    return this.sectionsService.createSubject(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/periods")
  @ApiOperation({ summary: "Create a section-scoped academic period" })
  async createPeriod(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = periodSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ACADEMIC_PERIOD", issues: parsed.error.issues });
    return this.sectionsService.createPeriod(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/offerings")
  @ApiOperation({ summary: "Create a subject offering within a section and class" })
  async createOffering(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = offeringSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBJECT_OFFERING", issues: parsed.error.issues });
    return this.sectionsService.createOffering(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Post(":sectionId/assessments")
  @ApiOperation({ summary: "Create an assessment linked to a section period and offering" })
  async createAssessment(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (![...admins, "EXAM_OFFICER"].includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = assessmentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ASSESSMENT", issues: parsed.error.issues });
    return this.sectionsService.createAssessment(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data);
  }

  @Patch(":sectionId/offerings/:offeringId/teacher")
  @ApiOperation({ summary: "Assign or unassign an active teacher from a subject offering" })
  async assignOfferingTeacher(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Param("offeringId") offeringId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = offeringAssignmentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_TEACHER_ASSIGNMENT", issues: parsed.error.issues });
    return this.sectionsService.assignOfferingTeacher(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, offeringId, parsed.data.teacherId);
  }

  @Patch(":sectionId/classes/:classId/class-teacher")
  @ApiOperation({ summary: "Designate or clear the class teacher for one section class" })
  async designateClassTeacher(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Param("classId") classId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = classTeacherSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CLASS_TEACHER", issues: parsed.error.issues });
    return this.sectionsService.designateClassTeacher(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, classId, parsed.data.teacherId);
  }

  @Patch(":sectionId/assign")
  @ApiOperation({ summary: "Explicitly assign one legacy academic record to a reviewed section" })
  async assign(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = assignmentSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SECTION_MAPPING", issues: parsed.error.issues });
    return this.sectionsService.resolveLegacyMapping(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data.targetType, parsed.data.targetId);
  }

  @Post(":sectionId/review-configuration")
  @ApiOperation({ summary: "Record local review of a section configuration" })
  async reviewConfiguration(@Req() request: SchoolRequest, @Param("sectionId") sectionId: string, @Body() raw: unknown) {
    const actor = request.principal!;
    if (!admins.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = noteSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "REVIEW_NOTE_REQUIRED", issues: parsed.error.issues });
    return this.sectionsService.reviewConfiguration(actor.tenantId, actor.memberId, request.headers["x-request-id"] ?? "not-provided", sectionId, parsed.data.note);
  }
}
