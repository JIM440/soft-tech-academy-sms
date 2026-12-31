import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";
import type { SchoolPrincipal } from "../../auth/auth.guard.js";

@Injectable()
export class ResultOptionsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(actor: SchoolPrincipal) {
    return this.prisma.withTenant(actor.tenantId, async (tx) => {
      const classWhere = { tenantId: actor.tenantId, active: true, ...(actor.role === "TEACHER" ? { offerings: { some: { teacherId: actor.memberId, active: true } } } : {}) };
      const allowedClasses = actor.role === "TEACHER" ? await tx.schoolClass.findMany({ where: classWhere, select: { sectionId: true } }) : [];
      const allowedSectionIds = [...new Set(allowedClasses.map((item) => item.sectionId).filter((id): id is string => id !== null))];
      const [classes, periods, academicYears] = await Promise.all([
        tx.schoolClass.findMany({ where: classWhere, select: { id: true, name: true, level: true, sectionId: true }, orderBy: [{ position: "asc" }, { name: "asc" }] }),
        tx.academicPeriod.findMany({ where: { tenantId: actor.tenantId, ...(actor.role === "TEACHER" ? { sectionId: { in: allowedSectionIds } } : {}) }, select: { id: true, name: true, sectionId: true, academicYearId: true, academicYear: { select: { name: true, active: true } } }, orderBy: [{ academicYear: { startsOn: "desc" } }, { position: "asc" }] }),
        tx.academicYear.findMany({ where: { tenantId: actor.tenantId, ...(actor.role === "TEACHER" ? { sectionId: { in: allowedSectionIds } } : {}) }, select: { id: true, name: true, active: true, sectionId: true }, orderBy: [{ active: "desc" }, { startsOn: "desc" }] }),
      ]);
      const sections = await tx.academicSection.findMany({ where: { tenantId: actor.tenantId, state: "ACTIVE", ...(actor.role === "TEACHER" ? { id: { in: [...new Set(classes.map((item) => item.sectionId).filter((id): id is string => id !== null))] } } : {}) }, select: { id: true, name: true, educationLevel: true, subsystem: true }, orderBy: { name: "asc" } });
      return { data: { sections, classes, periods, academicYears } };
    });
  }
}
