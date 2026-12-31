import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

@Injectable()
export class AcademicSectionsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [tenant, sections, reviews] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId }, select: { academicSetupReviewRequired: true } }),
        tx.academicSection.findMany({ where: { tenantId, state: "ACTIVE" }, select: { id: true, name: true, educationLevel: true, subsystem: true, defaultDocumentLanguage: true, configurationReviewed: true }, orderBy: { name: "asc" } }),
        tx.academicSectionBackfillReview.findMany({ where: { tenantId, state: "PENDING" }, select: { id: true, targetType: true, targetId: true, createdAt: true }, orderBy: [{ targetType: "asc" }, { createdAt: "asc" }], take: 500 }),
      ]);
      return { data: { academicSetupReviewRequired: tenant?.academicSetupReviewRequired ?? true, sections, pendingBackfill: reviews } };
    });
  }

  async structure(tenantId: string, sectionId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      const [classes, academicYears, subjects, offerings, periods, assessments, teachers, gradingPolicies, academicComments] = await Promise.all([
        tx.schoolClass.findMany({ where: { tenantId, sectionId, active: true }, select: { id: true, name: true, level: true, classTeacherId: true, classTeacher: { select: { fullName: true } } } }),
        tx.academicYear.findMany({ where: { tenantId, sectionId }, select: { id: true, name: true, active: true, startsOn: true, endsOn: true }, orderBy: [{ active: "desc" }, { startsOn: "desc" }] }),
        tx.subject.findMany({ where: { tenantId, sectionId, active: true }, select: { id: true, code: true, name: true } }),
        tx.subjectOffering.findMany({ where: { tenantId, sectionId, active: true }, select: { id: true, classId: true, subjectId: true, teacherId: true, coefficient: true, maxMark: true, teacher: { select: { fullName: true } }, schoolClass: { select: { name: true } }, subject: { select: { name: true } } } }),
        tx.academicPeriod.findMany({ where: { tenantId, sectionId }, select: { id: true, name: true, kind: true, academicYearId: true, academicYear: { select: { name: true } } }, orderBy: [{ academicYear: { startsOn: "desc" } }, { position: "asc" }] }),
        tx.assessment.findMany({ where: { tenantId, sectionId }, select: { id: true, name: true, periodId: true, offeringId: true, maxMark: true, weight: true } }),
        tx.tenantMember.findMany({ where: { tenantId, role: "TEACHER", status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
        tx.gradingPolicy.findMany({ where: { tenantId, sectionId }, orderBy: { version: "desc" }, take: 20 }),
        tx.academicComment.findMany({ where: { tenantId, sectionId, active: true }, orderBy: [{ code: "asc" }, { language: "asc" }] }),
      ]);
      return { data: { classes, academicYears, subjects, teachers, offerings: offerings.map((item) => ({ ...item, coefficient: Number(item.coefficient), maxMark: Number(item.maxMark) })), periods, assessments: assessments.map((item) => ({ ...item, maxMark: Number(item.maxMark), weight: Number(item.weight) })), gradingPolicies, academicComments } };
    });
  }

  async createSection(tenantId: string, actorId: string, requestId: string, input: { name: string; educationLevel: "PRIMARY" | "SECONDARY"; subsystem: "ANGLOPHONE" | "FRANCOPHONE"; defaultDocumentLanguage: "en" | "fr" }) {
    try {
      const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
        const section = await tx.academicSection.create({ data: { tenantId, ...input }, select: { id: true, name: true, educationLevel: true, subsystem: true, state: true, defaultDocumentLanguage: true, configurationReviewed: true } });
        const remaining = await tx.academicSectionBackfillReview.count({ where: { tenantId, state: "PENDING" } });
        if (remaining === 0) await tx.tenant.update({ where: { id: tenantId }, data: { academicSetupReviewRequired: false } });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_SECTION_CREATED", targetType: "AcademicSection", targetId: section.id, requestId, metadata: { educationLevel: section.educationLevel, subsystem: section.subsystem } } });
        return section;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SECTION_NAME_ALREADY_USED", message: "A section with this name already exists in the institution." });
      throw error;
    }
  }

  async createClass(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { name: string; level: string; position: number }) {
    const section = await this.prisma.withTenant(tenantId, (tx) => tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } }));
    if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
    try {
      const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
        const record = await tx.schoolClass.create({ data: { tenantId, sectionId, ...input }, select: { id: true, name: true, level: true, sectionId: true } });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "SCHOOL_CLASS_CREATED", targetType: "SchoolClass", targetId: record.id, requestId, metadata: { sectionId } } });
        return record;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "CLASS_NAME_ALREADY_USED" });
      throw error;
    }
  }

  async createYear(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { name: string; startsOn: string; endsOn: string; active: boolean }) {
    try {
      const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
        const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
        if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
        if (input.active) await tx.academicYear.updateMany({ where: { tenantId, sectionId, active: true }, data: { active: false } });
        const record = await tx.academicYear.create({ data: { tenantId, sectionId, name: input.name, startsOn: new Date(input.startsOn), endsOn: new Date(input.endsOn), active: input.active }, select: { id: true, name: true, startsOn: true, endsOn: true, active: true, sectionId: true } });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_YEAR_CREATED", targetType: "AcademicYear", targetId: record.id, requestId, metadata: { sectionId, active: record.active } } });
        return record;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "ACADEMIC_YEAR_NAME_ALREADY_USED" });
      throw error;
    }
  }

  async createSubject(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { code: string; name: string }) {
    try {
      const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
        const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
        if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
        const record = await tx.subject.create({ data: { tenantId, sectionId, code: input.code.toUpperCase(), name: input.name }, select: { id: true, code: true, name: true, sectionId: true } });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "SUBJECT_CREATED", targetType: "Subject", targetId: record.id, requestId, metadata: { sectionId, code: record.code } } });
        return record;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "SUBJECT_CODE_ALREADY_USED" });
      throw error;
    }
  }

  async createPeriod(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { academicYearId: string; name: string; kind: "SEQUENCE" | "TERM" | "SEMESTER" | "ANNUAL" | "CUSTOM"; position: number }) {
    const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const year = await tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId, sectionId }, select: { id: true } });
      if (!year) throw new ConflictException({ code: "PERIOD_YEAR_SECTION_MISMATCH" });
      const period = await tx.academicPeriod.create({ data: { tenantId, sectionId, academicYearId: year.id, name: input.name, kind: input.kind, position: input.position }, select: { id: true, name: true, kind: true, academicYearId: true, sectionId: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_PERIOD_CREATED", targetType: "AcademicPeriod", targetId: period.id, requestId, metadata: { sectionId, academicYearId: year.id } } });
      return period;
    });
    return { data };
  }

  async createOffering(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { classId: string; subjectId: string; teacherId?: string | undefined; coefficient: number; maxMark: number }) {
    try {
      const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
        const [schoolClass, subject, teacher] = await Promise.all([
          tx.schoolClass.findFirst({ where: { id: input.classId, tenantId, sectionId, active: true }, select: { id: true } }),
          tx.subject.findFirst({ where: { id: input.subjectId, tenantId, sectionId, active: true }, select: { id: true } }),
          input.teacherId ? tx.tenantMember.findFirst({ where: { id: input.teacherId, tenantId, status: "ACTIVE", role: "TEACHER" }, select: { id: true } }) : Promise.resolve(null),
        ]);
        if (!schoolClass || !subject || (input.teacherId && !teacher)) throw new ConflictException({ code: "OFFERING_SECTION_MISMATCH", message: "Choose a class, subject, and active teacher in the same school section." });
        const offering = await tx.subjectOffering.create({ data: { tenantId, sectionId, classId: schoolClass.id, subjectId: subject.id, teacherId: teacher?.id ?? null, coefficient: input.coefficient, maxMark: input.maxMark }, select: { id: true, sectionId: true, classId: true, subjectId: true, teacherId: true, coefficient: true, maxMark: true } });
        await tx.auditEvent.create({ data: { tenantId, actorId, action: "SUBJECT_OFFERING_CREATED", targetType: "SubjectOffering", targetId: offering.id, requestId, metadata: { sectionId, classId: schoolClass.id, subjectId: subject.id, teacherId: teacher?.id ?? null } } });
        return offering;
      });
      return { data };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "OFFERING_ALREADY_EXISTS" });
      throw error;
    }
  }

  async createAssessment(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { periodId: string; offeringId: string; name: string; maxMark: number; weight: number; position: number }) {
    const data = await this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const [period, offering] = await Promise.all([
        tx.academicPeriod.findFirst({ where: { id: input.periodId, tenantId, sectionId }, select: { id: true } }),
        tx.subjectOffering.findFirst({ where: { id: input.offeringId, tenantId, sectionId, active: true }, select: { id: true } }),
      ]);
      if (!period || !offering) throw new ConflictException({ code: "ASSESSMENT_SECTION_MISMATCH" });
      const assessment = await tx.assessment.create({ data: { tenantId, sectionId, periodId: period.id, offeringId: offering.id, name: input.name, maxMark: input.maxMark, weight: input.weight, position: input.position }, select: { id: true, sectionId: true, periodId: true, offeringId: true, name: true, maxMark: true, weight: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "ASSESSMENT_CREATED", targetType: "Assessment", targetId: assessment.id, requestId, metadata: { sectionId, periodId: period.id, offeringId: offering.id } } });
      return assessment;
    });
    return { data };
  }

  async assignOfferingTeacher(tenantId: string, actorId: string, requestId: string, sectionId: string, offeringId: string, teacherId: string | null) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const offering = await tx.subjectOffering.findFirst({ where: { id: offeringId, tenantId, sectionId, active: true }, select: { id: true } });
      if (!offering) throw new NotFoundException({ code: "OFFERING_NOT_FOUND" });
      const teacher = teacherId ? await tx.tenantMember.findFirst({ where: { id: teacherId, tenantId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } }) : null;
      if (teacherId && !teacher) throw new ConflictException({ code: "TEACHER_UNAVAILABLE", message: "Choose an active teacher from this institution." });
      await tx.subjectOffering.update({ where: { id: offering.id }, data: { teacherId: teacher?.id ?? null } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "SUBJECT_OFFERING_TEACHER_ASSIGNED", targetType: "SubjectOffering", targetId: offering.id, requestId, metadata: { teacherId: teacher?.id ?? null, sectionId } } });
      return { data: { offeringId: offering.id, teacherId: teacher?.id ?? null } };
    });
  }

  async designateClassTeacher(tenantId: string, actorId: string, requestId: string, sectionId: string, classId: string, teacherId: string | null) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const schoolClass = await tx.schoolClass.findFirst({ where: { id: classId, tenantId, sectionId, active: true }, select: { id: true } });
      if (!schoolClass) throw new NotFoundException({ code: "CLASS_NOT_FOUND" });
      const teacher = teacherId ? await tx.tenantMember.findFirst({ where: { id: teacherId, tenantId, role: "TEACHER", status: "ACTIVE" }, select: { id: true } }) : null;
      if (teacherId && !teacher) throw new ConflictException({ code: "TEACHER_UNAVAILABLE", message: "Choose an active teacher from this institution." });
      await tx.schoolClass.update({ where: { id: schoolClass.id }, data: { classTeacherId: teacher?.id ?? null } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "CLASS_TEACHER_DESIGNATED", targetType: "SchoolClass", targetId: schoolClass.id, requestId, metadata: { teacherId: teacher?.id ?? null, sectionId } } });
      return { data: { classId: schoolClass.id, teacherId: teacher?.id ?? null } };
    });
  }

  async createGradingPolicy(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { assessmentMode: "NUMERIC" | "COMPETENCY" | "MIXED"; passingPercent: number; promotionPassPercent: number; gradeBands: { label: string; minimumPercent: number }[]; competencyLevels: { code: string; label: string; rank: number; percentValue: number }[]; honourRoll: { enabled: boolean; minimumPercent: number; minimumRank: number | null; requiresPromotionEligibility: boolean } }) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      const previous = await tx.gradingPolicy.findFirst({ where: { tenantId, sectionId }, orderBy: { version: "desc" }, select: { version: true } });
      const config = { passingPercent: input.passingPercent, promotionPassPercent: input.promotionPassPercent, gradeBands: [...input.gradeBands].sort((a, b) => b.minimumPercent - a.minimumPercent), competencyLevels: [...input.competencyLevels].sort((a, b) => a.rank - b.rank), honourRoll: input.honourRoll };
      const policy = await tx.gradingPolicy.create({ data: { tenantId, sectionId, version: (previous?.version ?? 0) + 1, assessmentMode: input.assessmentMode, config, createdBy: actorId } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "GRADING_POLICY_VERSION_CREATED", targetType: "GradingPolicy", targetId: policy.id, requestId, metadata: { sectionId, version: policy.version, assessmentMode: policy.assessmentMode } } });
      return { data: policy };
    });
  }

  async saveAcademicComment(tenantId: string, actorId: string, requestId: string, sectionId: string, input: { code: string; language: "en" | "fr"; minimumPercent: number; maximumPercent: number; text: string; active: boolean }) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      const comment = await tx.academicComment.upsert({ where: { tenantId_sectionId_code_language: { tenantId, sectionId, code: input.code, language: input.language } }, create: { tenantId, sectionId, ...input, createdBy: actorId }, update: { minimumPercent: input.minimumPercent, maximumPercent: input.maximumPercent, text: input.text, active: input.active } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_COMMENT_SAVED", targetType: "AcademicComment", targetId: comment.id, requestId, metadata: { sectionId, code: comment.code, language: comment.language } } });
      return { data: comment };
    });
  }

  async resolveLegacyMapping(tenantId: string, actorId: string, requestId: string, sectionId: string, targetType: "AcademicYear" | "SchoolClass" | "Subject" | "SubjectOffering" | "AcademicPeriod" | "Enrollment" | "Assessment" | "ResultRun" | "ResultSnapshot" | "Mark", targetId: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const section = await tx.academicSection.findFirst({ where: { id: sectionId, tenantId, state: "ACTIVE" }, select: { id: true } });
      if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      let count = 0;
      if (targetType === "SchoolClass") count = (await tx.schoolClass.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      else if (targetType === "AcademicYear") count = (await tx.academicYear.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      else if (targetType === "Subject") count = (await tx.subject.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      else if (targetType === "SubjectOffering") {
        const offering = await tx.subjectOffering.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, subject: { select: { sectionId: true } } } });
        if (!offering || offering.schoolClass.sectionId !== sectionId || offering.subject.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and subject to this section before mapping the offering." });
        count = (await tx.subjectOffering.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "AcademicPeriod") {
        const period = await tx.academicPeriod.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { academicYear: { select: { sectionId: true } } } });
        if (!period || period.academicYear.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked academic year to this section first." });
        count = (await tx.academicPeriod.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "Enrollment") {
        const enrollment = await tx.enrollment.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, academicYear: { select: { sectionId: true } } } });
        if (!enrollment || enrollment.schoolClass.sectionId !== sectionId || enrollment.academicYear.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and academic year to this section first." });
        count = (await tx.enrollment.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "ResultRun") {
        const run = await tx.resultRun.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { schoolClass: { select: { sectionId: true } }, period: { select: { sectionId: true } } } });
        if (!run || run.schoolClass.sectionId !== sectionId || run.period.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked class and period to this section first." });
        count = (await tx.resultRun.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "ResultSnapshot") {
        const snapshot = await tx.resultSnapshot.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { resultRun: { select: { sectionId: true } } } });
        if (!snapshot || snapshot.resultRun.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked result run to this section first." });
        count = (await tx.resultSnapshot.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else if (targetType === "Mark") {
        const mark = await tx.mark.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { assessment: { select: { sectionId: true } }, enrollment: { select: { sectionId: true } } } });
        if (!mark || mark.assessment.sectionId !== sectionId || mark.enrollment.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked assessment and enrollment to this section first." });
        count = (await tx.mark.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      } else {
        const assessment = await tx.assessment.findFirst({ where: { id: targetId, tenantId, sectionId: null }, select: { period: { select: { sectionId: true } }, offering: { select: { sectionId: true } } } });
        if (!assessment || assessment.period.sectionId !== sectionId || assessment.offering.sectionId !== sectionId) throw new ConflictException({ code: "SECTION_MAPPING_MISMATCH", message: "Assign the linked period and subject offering to this section first." });
        count = (await tx.assessment.updateMany({ where: { id: targetId, tenantId, sectionId: null }, data: { sectionId } })).count;
      }
      if (count !== 1) throw new ConflictException({ code: "RECORD_ALREADY_MAPPED", message: "This record is unavailable or already assigned to a section." });
      await tx.academicSectionBackfillReview.updateMany({ where: { tenantId, targetType, targetId, state: "PENDING" }, data: { state: "RESOLVED", resolvedBy: actorId, resolvedAt: new Date(), note: "Assigned to section " + sectionId } });
      const remaining = await tx.academicSectionBackfillReview.count({ where: { tenantId, state: "PENDING" } });
      await tx.tenant.update({ where: { id: tenantId }, data: { academicSetupReviewRequired: remaining > 0 } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_SECTION_MAPPING_RESOLVED", targetType, targetId, requestId, metadata: { sectionId } } });
      return { data: { targetType, targetId, sectionId, remainingReviewCount: remaining } };
    });
  }

  async reviewConfiguration(tenantId: string, actorId: string, requestId: string, sectionId: string, note: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const section = await tx.academicSection.updateMany({ where: { id: sectionId, tenantId, state: "ACTIVE" }, data: { configurationReviewed: true } });
      if (section.count !== 1) throw new NotFoundException({ code: "SECTION_NOT_FOUND" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "ACADEMIC_SECTION_CONFIGURATION_REVIEWED", targetType: "AcademicSection", targetId: sectionId, reason: note, requestId } });
      return { data: { sectionId, configurationReviewed: true } };
    });
  }
}
