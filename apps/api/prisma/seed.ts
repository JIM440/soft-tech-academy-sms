import dotenv from "dotenv";
import * as argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

dotenv.config({ path: ["../../.env", ".env"] });

if (process.env.SEED_SAMPLE_DATA !== "true" || process.env.NODE_ENV === "production") {
  throw new Error("Sample data is disabled. Set SEED_SAMPLE_DATA=true in an isolated non-production environment.");
}
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DIRECT_URL or DATABASE_URL_UNPOOLED is required for seeding.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const fixtures = [
  { id: "10000000-0000-4000-8000-000000000001", code: "BUEA01", slug: "mount-horizon-college", name: "Mount Horizon College", town: "Buea", region: "South-West", division: "Fako" },
  { id: "10000000-0000-4000-8000-000000000002", code: "DOU02", slug: "riverstone-academy", name: "Riverstone Academy", town: "Douala", region: "Littoral", division: "Wouri" },
  { id: "10000000-0000-4000-8000-000000000003", code: "YAO03", slug: "greenfield-bilingual-school", name: "Greenfield Bilingual School", town: "Yaoundé", region: "Centre", division: "Mfoundi" },
  { id: "10000000-0000-4000-8000-000000000004", code: "BAF04", slug: "pinecrest-learning-centre", name: "Pinecrest Learning Centre", town: "Bafoussam", region: "West", division: "Mifi" },
];

try {
  for (const fixture of fixtures) {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${fixture.id}, true)`;
      await tx.tenant.upsert({
        where: { id: fixture.id },
        create: { ...fixture, status: "ACTIVE", listedPublicly: true },
        update: { code: fixture.code, slug: fixture.slug, name: fixture.name, town: fixture.town, region: fixture.region, division: fixture.division, status: "ACTIVE", listedPublicly: true },
      });
    });
  }
  const demoTenantId = fixtures[0]!.id;
  const demoPasswordHash = await argon2.hash("SoftTechDemo2026!");
  const demoMembers = [
    { id: "30000000-0000-4000-8000-000000000001", email: "administrator@softtech.local", fullName: "School Administrator", role: "SCHOOL_ADMIN" as const },
    { id: "30000000-0000-4000-8000-000000000002", email: "principal@softtech.local", fullName: "Academic Principal", role: "PRINCIPAL" as const },
    { id: "30000000-0000-4000-8000-000000000003", email: "exams@softtech.local", fullName: "Examination Officer", role: "EXAM_OFFICER" as const },
    { id: "30000000-0000-4000-8000-000000000004", email: "teacher@softtech.local", fullName: "Class Teacher", role: "TEACHER" as const },
    { id: "30000000-0000-4000-8000-000000000005", email: "bursar@softtech.local", fullName: "Finance Officer", role: "BURSAR" as const },
    { id: "30000000-0000-4000-8000-000000000006", email: "parent@softtech.local", fullName: "Aline Manga's Parent", role: "PARENT" as const },
  ];
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${demoTenantId}, true)`;
    for (const member of demoMembers) await tx.tenantMember.upsert({
      where: { id: member.id },
      create: { ...member, tenantId: demoTenantId, normalizedEmail: member.email, passwordHash: demoPasswordHash, status: "ACTIVE", mustResetPassword: false },
      update: { email: member.email, normalizedEmail: member.email, fullName: member.fullName, passwordHash: demoPasswordHash, role: member.role, status: "ACTIVE", mustResetPassword: false },
    });

    // Fictional academic records make each school-side demo role land in a usable mobile workspace.
    const yearId = "40000000-0000-4000-8000-000000000001";
    const termId = "41000000-0000-4000-8000-000000000001";
    const classes = [
      { id: "42000000-0000-4000-8000-000000000001", name: "Form 3A", level: "Form 3", position: 1 },
      { id: "42000000-0000-4000-8000-000000000002", name: "Form 4B", level: "Form 4", position: 2 },
    ];
    const subjects = [
      { id: "43000000-0000-4000-8000-000000000001", code: "CS", name: "Computer Science" },
      { id: "43000000-0000-4000-8000-000000000002", code: "MATH", name: "Mathematics" },
    ];
    await tx.academicYear.upsert({ where: { id: yearId }, create: { id: yearId, tenantId: demoTenantId, name: "2026/2027", startsOn: new Date("2026-09-01T00:00:00.000Z"), endsOn: new Date("2027-07-31T00:00:00.000Z"), active: true }, update: { active: true } });
    for (const item of classes) await tx.schoolClass.upsert({ where: { id: item.id }, create: { ...item, tenantId: demoTenantId }, update: { name: item.name, level: item.level, active: true, position: item.position } });
    await tx.academicPeriod.upsert({ where: { id: termId }, create: { id: termId, tenantId: demoTenantId, academicYearId: yearId, name: "Term 1", kind: "TERM", position: 1 }, update: { name: "Term 1", kind: "TERM", position: 1 } });
    for (const item of subjects) await tx.subject.upsert({ where: { id: item.id }, create: { ...item, tenantId: demoTenantId }, update: { code: item.code, name: item.name, active: true } });

    const teacherId = demoMembers[3]!.id;
    const offerings = [
      { id: "44000000-0000-4000-8000-000000000001", classId: classes[0]!.id, subjectId: subjects[0]!.id, coefficient: 2 },
      { id: "44000000-0000-4000-8000-000000000002", classId: classes[1]!.id, subjectId: subjects[0]!.id, coefficient: 2 },
      { id: "44000000-0000-4000-8000-000000000003", classId: classes[1]!.id, subjectId: subjects[1]!.id, coefficient: 3 },
    ];
    for (const item of offerings) await tx.subjectOffering.upsert({ where: { id: item.id }, create: { ...item, tenantId: demoTenantId, teacherId, maxMark: 20 }, update: { ...item, teacherId, active: true } });

    // The isolated demo can be reseeded even after its sample result was published.
    await tx.resultRun.updateMany({ where: { tenantId: demoTenantId, classId: { in: classes.map((item) => item.id) }, status: { in: ["SUBMITTED", "APPROVED", "PUBLISHED"] } }, data: { status: "DRAFT", approvedAt: null } });

    const learners = [
      { id: "45000000-0000-4000-8000-000000000001", matricule: "MH-2601", givenName: "Aline", familyName: "Manga", classId: classes[0]!.id },
      { id: "45000000-0000-4000-8000-000000000002", matricule: "MH-2602", givenName: "Brice", familyName: "Njoya", classId: classes[0]!.id },
      { id: "45000000-0000-4000-8000-000000000003", matricule: "MH-2603", givenName: "Chantal", familyName: "Ewane", classId: classes[0]!.id },
      { id: "45000000-0000-4000-8000-000000000004", matricule: "MH-2604", givenName: "Dylan", familyName: "Fonjong", classId: classes[1]!.id },
      { id: "45000000-0000-4000-8000-000000000005", matricule: "MH-2605", givenName: "Esther", familyName: "Tambe", classId: classes[1]!.id },
      { id: "45000000-0000-4000-8000-000000000006", matricule: "MH-2606", givenName: "Fabrice", familyName: "Asong", classId: classes[1]!.id },
    ];
    const enrollmentByStudent = new Map<string, string>();
    for (const item of learners) {
      await tx.student.upsert({ where: { id: item.id }, create: { id: item.id, tenantId: demoTenantId, matricule: item.matricule, givenName: item.givenName, familyName: item.familyName }, update: { matricule: item.matricule, givenName: item.givenName, familyName: item.familyName } });
      const enrollmentId = `46000000-0000-4000-8000-${String(1 + learners.indexOf(item)).padStart(12, "0")}`;
      enrollmentByStudent.set(item.id, enrollmentId);
      await tx.enrollment.upsert({ where: { id: enrollmentId }, create: { id: enrollmentId, tenantId: demoTenantId, studentId: item.id, academicYearId: yearId, classId: item.classId, status: "ACTIVE" }, update: { classId: item.classId, status: "ACTIVE" } });
    }
    const assessments = offerings.map((item, index) => ({ id: `47000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, offeringId: item.id, name: "Continuous assessment 1" }));
    for (const item of assessments) await tx.assessment.upsert({ where: { id: item.id }, create: { id: item.id, tenantId: demoTenantId, periodId: termId, offeringId: item.offeringId, name: item.name, maxMark: 20, position: 1 }, update: { periodId: termId, offeringId: item.offeringId, name: item.name, maxMark: 20 } });
    for (let index = 0; index < learners.length; index += 1) {
      const student = learners[index]!;
      const enrollmentId = enrollmentByStudent.get(student.id)!;
      const matchingOfferings = offerings.filter((item) => item.classId === student.classId);
      for (const offering of matchingOfferings) {
        const assessment = assessments[offerings.indexOf(offering)]!;
        const markId = `48000000-0000-4000-8000-${String(index * 3 + offerings.indexOf(offering) + 1).padStart(12, "0")}`;
        const hasScore = (index === 0 && offerings.indexOf(offering) === 0) || (index + offerings.indexOf(offering)) % 3 !== 0;
        await tx.mark.upsert({ where: { tenantId_assessmentId_enrollmentId: { tenantId: demoTenantId, assessmentId: assessment.id, enrollmentId } }, create: { id: markId, tenantId: demoTenantId, assessmentId: assessment.id, enrollmentId, score: hasScore ? 11 + ((index * 3) % 9) : null, status: hasScore ? "SCORED" : "MISSING", updatedBy: teacherId }, update: { score: hasScore ? 11 + ((index * 3) % 9) : null, status: hasScore ? "SCORED" : "MISSING", updatedBy: teacherId } });
      }
    }
    await tx.parentStudentAccess.upsert({ where: { tenantId_memberId_studentId: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[0]!.id } }, create: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[0]!.id }, update: { active: true } });
    await tx.parentStudentAccess.upsert({ where: { tenantId_memberId_studentId: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[1]!.id } }, create: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[1]!.id }, update: { active: true } });
    for (const item of classes) {
      const status = item.id === classes[0]!.id ? "PUBLISHED" as const : "DRAFT" as const;
      await tx.resultRun.upsert({ where: { tenantId_periodId_classId: { tenantId: demoTenantId, periodId: termId, classId: item.id } }, create: { id: `49000000-0000-4000-8000-${String(classes.indexOf(item) + 1).padStart(12, "0")}`, tenantId: demoTenantId, periodId: termId, classId: item.id, status, approvedAt: status === "PUBLISHED" ? new Date("2026-12-20T09:00:00.000Z") : null, publishedAt: status === "PUBLISHED" ? new Date("2026-12-22T09:00:00.000Z") : null }, update: { status, approvedAt: status === "PUBLISHED" ? new Date("2026-12-20T09:00:00.000Z") : null, publishedAt: status === "PUBLISHED" ? new Date("2026-12-22T09:00:00.000Z") : null } });
    }
  });
  process.stdout.write("Seeded four institution listings, six staff and parent role accounts, and fictional academic records for the Mount Horizon mobile demo.\n");
} finally { await db.$disconnect(); }
