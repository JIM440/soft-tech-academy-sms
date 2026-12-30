import dotenv from "dotenv";
import * as argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

dotenv.config({ path: ["../../.env", ".env"] });

if (process.env.SEED_SAMPLE_DATA !== "true" || process.env.NODE_ENV === "production") {
  throw new Error("Sample data is disabled. Set SEED_SAMPLE_DATA=true in an isolated non-production environment.");
}
const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DIRECT_URL or DATABASE_URL_UNPOOLED is required for seeding.");

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 4, connectionTimeoutMillis: 30_000 }),
  transactionOptions: { maxWait: 30_000, timeout: 120_000 },
});
const fixtures = [
  { id: "10000000-0000-4000-8000-000000000001", code: "BUEA01", slug: "mount-horizon-college", name: "Mount Horizon College", town: "Buea", region: "South-West", division: "Fako" },
  { id: "10000000-0000-4000-8000-000000000002", code: "DOU02", slug: "riverstone-academy", name: "Riverstone Academy", town: "Douala", region: "Littoral", division: "Wouri" },
  { id: "10000000-0000-4000-8000-000000000003", code: "YAO03", slug: "greenfield-bilingual-school", name: "Greenfield Bilingual School", town: "Yaoundé", region: "Centre", division: "Mfoundi" },
  { id: "10000000-0000-4000-8000-000000000004", code: "BAF04", slug: "pinecrest-learning-centre", name: "Pinecrest Learning Centre", town: "Bafoussam", region: "West", division: "Mifi" },
  { id: "10000000-0000-4000-8000-000000000005", code: "LIM05", slug: "coastal-heights-school", name: "Coastal Heights School", town: "Limbe", region: "South-West", division: "Fako" },
  { id: "10000000-0000-4000-8000-000000000006", code: "BAM06", slug: "bambui-valley-academy", name: "Bambui Valley Academy", town: "Bamenda", region: "North-West", division: "Mezam" },
  { id: "10000000-0000-4000-8000-000000000007", code: "GAR07", slug: "green-savannah-college", name: "Green Savannah College", town: "Garoua", region: "North", division: "Benue" },
  { id: "10000000-0000-4000-8000-000000000008", code: "BER08", slug: "sunrise-bilingual-academy", name: "Sunrise Bilingual Academy", town: "Bertoua", region: "East", division: "Lom-et-Djerem" },
  { id: "10000000-0000-4000-8000-000000000009", code: "KRI09", slug: "kribi-oceanview-school", name: "Kribi Oceanview School", town: "Kribi", region: "South", division: "Ocean" },
  { id: "10000000-0000-4000-8000-000000000010", code: "MAR10", slug: "maroua-northstar-college", name: "Maroua Northstar College", town: "Maroua", region: "Far North", division: "Diamaré" },
  { id: "10000000-0000-4000-8000-000000000011", code: "EDE11", slug: "edea-river-school", name: "Edea River School", town: "Edea", region: "Littoral", division: "Sanaga-Maritime" },
  { id: "10000000-0000-4000-8000-000000000012", code: "DSC12", slug: "dschang-hills-academy", name: "Dschang Hills Academy", town: "Dschang", region: "West", division: "Menoua" },
  { id: "10000000-0000-4000-8000-000000000013", code: "TIK13", slug: "tiko-community-college", name: "Tiko Community College", town: "Tiko", region: "South-West", division: "Fako" },
  { id: "10000000-0000-4000-8000-000000000014", code: "KUM14", slug: "kumba-central-school", name: "Kumba Central School", town: "Kumba", region: "South-West", division: "Meme" },
  { id: "10000000-0000-4000-8000-000000000015", code: "KRI15", slug: "kribi-coastal-academy", name: "Kribi Coastal Academy", town: "Kribi", region: "South", division: "Ocean" },
  { id: "10000000-0000-4000-8000-000000000016", code: "BAM16", slug: "bambui-learning-centre", name: "Bambui Learning Centre", town: "Bambui", region: "North-West", division: "Mezam" },
  { id: "10000000-0000-4000-8000-000000000017", code: "LOU17", slug: "loum-greenfield-school", name: "Loum Greenfield School", town: "Loum", region: "Littoral", division: "Moungo" },
  { id: "10000000-0000-4000-8000-000000000018", code: "MUT18", slug: "mutengene-horizon-academy", name: "Mutengene Horizon Academy", town: "Mutengene", region: "South-West", division: "Fako" },
  { id: "10000000-0000-4000-8000-000000000019", code: "NKU19", slug: "nkongsamba-valley-school", name: "Nkongsamba Valley School", town: "Nkongsamba", region: "Littoral", division: "Moungo" },
  { id: "10000000-0000-4000-8000-000000000020", code: "MUE20", slug: "muyuka-bilingual-academy", name: "Muyuka Bilingual Academy", town: "Muyuka", region: "South-West", division: "Fako" },
];

const expandOnly = process.env.SEED_EXPAND_ONLY === "true";
const demoTenantId = fixtures[0]!.id;
const demoPasswordHash = await argon2.hash("SoftTechDemo2026!");
const demoMembers = [
  { id: "30000000-0000-4000-8000-000000000001", email: "administrator@softtech.local", fullName: "Miriam Tchoumi", role: "SCHOOL_ADMIN" as const },
  { id: "30000000-0000-4000-8000-000000000002", email: "principal@softtech.local", fullName: "Peter Mvondo", role: "PRINCIPAL" as const },
  { id: "30000000-0000-4000-8000-000000000003", email: "exams@softtech.local", fullName: "Grace Nkem", role: "EXAM_OFFICER" as const },
  { id: "30000000-0000-4000-8000-000000000004", email: "teacher@softtech.local", fullName: "Samuel Fongang", role: "TEACHER" as const },
  { id: "30000000-0000-4000-8000-000000000005", email: "bursar@softtech.local", fullName: "Carine Mbarga", role: "BURSAR" as const },
  { id: "30000000-0000-4000-8000-000000000006", email: "parent@softtech.local", fullName: "Jean Manga", role: "PARENT" as const },
];

try {
  if (!expandOnly) {
  for (const fixture of fixtures) {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${fixture.id}, true)`;
      await tx.tenant.upsert({
        where: { id: fixture.id },
        create: { ...fixture, status: "ACTIVE", listedPublicly: true, ...(fixture.id === "10000000-0000-4000-8000-000000000001" ? { academicSetupReviewRequired: false } : {}) },
        update: { code: fixture.code, slug: fixture.slug, name: fixture.name, town: fixture.town, region: fixture.region, division: fixture.division, status: "ACTIVE", listedPublicly: true, ...(fixture.id === "10000000-0000-4000-8000-000000000001" ? { academicSetupReviewRequired: false } : {}) },
      });
    });
  }
  const testimonialFixtures = [
    { slug: "demo-school-leadership", position: 1, payload: { fullName: "Miriam Tchoumi", role: "School administrator", institution: "Mount Horizon College", quote: "School records and daily tasks are easier to follow in one place.", quoteTranslation: { en: "School records and daily tasks are easier to follow in one place.", fr: "Les dossiers scolaires et les tâches quotidiennes sont plus faciles à suivre au même endroit." }, publicationConsent: true, mediaApprovalRecord: "DEMO_FIXTURE_FOR_LAYOUT_PREVIEW", imageUrl: "/reference/testimonial-administrator.png", imageAlt: "Illustrative portrait of a school administrator" } },
    { slug: "demo-teacher-workflow", position: 2, payload: { fullName: "Samuel Fongang", role: "Teacher", institution: "Riverstone Academy", quote: "I can focus on my classes and keep mark entry moving from my phone.", quoteTranslation: { en: "I can focus on my classes and keep mark entry moving from my phone.", fr: "Je peux me concentrer sur mes classes et continuer la saisie des notes depuis mon téléphone." }, publicationConsent: true, mediaApprovalRecord: "DEMO_FIXTURE_FOR_LAYOUT_PREVIEW", imageUrl: "/reference/testimonial-teacher.png", imageAlt: "Illustrative portrait of a teacher" } },
    { slug: "demo-family-updates", position: 3, payload: { fullName: "Amina Nfor", role: "Parent", institution: "Greenfield Bilingual School", quote: "Finding my child’s published results feels simple and clear.", quoteTranslation: { en: "Finding my child’s published results feels simple and clear.", fr: "Consulter les résultats publiés de mon enfant est simple et clair." }, publicationConsent: true, mediaApprovalRecord: "DEMO_FIXTURE_FOR_LAYOUT_PREVIEW", imageUrl: "/reference/testimonial-parent.png", imageAlt: "Illustrative portrait of a parent" } },
  ];
  for (const item of testimonialFixtures) {
    await db.platformWebsiteContent.upsert({ where: { type_slug: { type: "TESTIMONIAL", slug: item.slug } }, create: { type: "TESTIMONIAL", slug: item.slug, status: "PUBLISHED", position: item.position, payload: item.payload, updatedById: "00000000-0000-0000-0000-000000000000" }, update: { status: "PUBLISHED", position: item.position, payload: item.payload } });
  }
  const roleProfiles = [
    { role: "SCHOOL_ADMIN" as const, label: "administrator", person: "School Administrator" },
    { role: "PRINCIPAL" as const, label: "principal", person: "School Principal" },
    { role: "EXAM_OFFICER" as const, label: "exams", person: "Examination Officer" },
    { role: "TEACHER" as const, label: "teacher", person: "Class Teacher" },
    { role: "BURSAR" as const, label: "bursar", person: "School Bursar" },
    { role: "PARENT" as const, label: "parent", person: "Parent Account" },
  ];
  const studentGivenNames = ["Aline", "Brice", "Chantal", "David", "Esther", "Fabrice", "Grace", "Herve", "Irene", "Joel", "Karen", "Loic"];
  const studentFamilyNames = ["Manga", "Njoya", "Ewane", "Fonjong", "Tambe", "Asong", "Nkem", "Mballa", "Talla", "Fokam", "Mbarga", "Atangana"];
  for (let schoolIndex = 1; schoolIndex < fixtures.length; schoolIndex += 1) {
    const school = fixtures[schoolIndex]!;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${school.id}, true)`;
      await tx.tenantMember.createMany({
        data: roleProfiles.map((profile, roleIndex) => {
          const email = `${school.slug}-${profile.label}@softtech.local`;
          return { id: `30000000-0000-4000-8000-${String(100 + schoolIndex * 10 + roleIndex).padStart(12, "0")}`, tenantId: school.id, email, normalizedEmail: email, fullName: `${school.name} ${profile.person}`, passwordHash: demoPasswordHash, role: profile.role, status: "ACTIVE" as const, mustResetPassword: false };
        }),
        skipDuplicates: true,
      });
      await tx.student.createMany({
        data: Array.from({ length: 12 }, (_, index) => {
          const studentIndex = index + 1;
          return { id: `35000000-0000-4000-8000-${String(schoolIndex * 100 + studentIndex).padStart(12, "0")}`, tenantId: school.id, matricule: `${school.code}-${String(studentIndex).padStart(4, "0")}`, givenName: studentGivenNames[index]!, familyName: studentFamilyNames[index]! };
        }),
        skipDuplicates: true,
      });
    });
  }
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${demoTenantId}, true)`;
    await tx.tenantMember.createMany({
      data: demoMembers.map((member) => ({ ...member, tenantId: demoTenantId, normalizedEmail: member.email, passwordHash: demoPasswordHash, status: "ACTIVE" as const, mustResetPassword: false })),
      skipDuplicates: true,
    });
    const firstSchool = fixtures[0]!;
    await tx.student.createMany({
      data: Array.from({ length: 12 }, (_, index) => {
        const studentIndex = index + 1;
        return { id: `35000000-0000-4000-8000-${String(studentIndex).padStart(12, "0")}`, tenantId: firstSchool.id, matricule: `${firstSchool.code}-${String(studentIndex).padStart(4, "0")}`, givenName: studentGivenNames[index]!, familyName: studentFamilyNames[index]! };
      }),
      skipDuplicates: true,
    });
  });
  for (let schoolIndex = 0; schoolIndex < fixtures.length; schoolIndex += 1) {
    const school = fixtures[schoolIndex]!;
    const academicSectionId = `50000000-0000-4000-8000-${String(schoolIndex + 1).padStart(12, "0")}`;
    const academicYearId = `51000000-0000-4000-8000-${String(schoolIndex + 1).padStart(12, "0")}`;
    const termId = `52000000-0000-4000-8000-${String(schoolIndex + 1).padStart(12, "0")}`;
    const teacherId = schoolIndex === 0 ? demoMembers[3]!.id : `30000000-0000-4000-8000-${String(100 + schoolIndex * 10 + 3).padStart(12, "0")}`;
    const parentId = schoolIndex === 0 ? demoMembers[5]!.id : `30000000-0000-4000-8000-${String(100 + schoolIndex * 10 + 5).padStart(12, "0")}`;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${school.id}, true)`;
      await tx.academicSection.upsert({ where: { tenantId_name: { tenantId: school.id, name: "Secondary" } }, create: { id: academicSectionId, tenantId: school.id, name: "Secondary", educationLevel: "SECONDARY", subsystem: "ANGLOPHONE", defaultDocumentLanguage: "en", configurationReviewed: true }, update: { state: "ACTIVE", configurationReviewed: true } });
      const section = await tx.academicSection.findUniqueOrThrow({ where: { id: academicSectionId } });
      await tx.academicYear.upsert({ where: { tenantId_sectionId_name: { tenantId: school.id, sectionId: section.id, name: "2026/2027" } }, create: { id: academicYearId, tenantId: school.id, sectionId: section.id, name: "2026/2027", startsOn: new Date("2026-09-01T00:00:00.000Z"), endsOn: new Date("2027-07-31T00:00:00.000Z"), active: true }, update: { active: true } });
      const year = await tx.academicYear.findUniqueOrThrow({ where: { id: academicYearId } });
      const classRows = [
        { id: `53000000-0000-4000-8000-${String(schoolIndex * 2 + 1).padStart(12, "0")}`, name: "Form 3A", level: "Form 3", position: 1 },
        { id: `53000000-0000-4000-8000-${String(schoolIndex * 2 + 2).padStart(12, "0")}`, name: "Form 4A", level: "Form 4", position: 2 },
      ];
      await tx.schoolClass.createMany({ data: classRows.map((item) => ({ ...item, tenantId: school.id, sectionId: section.id, classTeacherId: teacherId })), skipDuplicates: true });
      await tx.academicPeriod.upsert({ where: { id: termId }, create: { id: termId, tenantId: school.id, sectionId: section.id, academicYearId: year.id, name: "Term 1", kind: "TERM", position: 1 }, update: { sectionId: section.id, academicYearId: year.id, name: "Term 1", kind: "TERM", position: 1 } });
      const starterSubjects = [
        { code: "ENG", name: "English Language" }, { code: "MTH", name: "Mathematics" },
        { code: "FRE", name: "French" }, { code: "BIO", name: "Biology" },
        { code: "PHY", name: "Physics" }, { code: "CHM", name: "Chemistry" },
        { code: "HIS", name: "History" }, { code: "ICT", name: "Computer Studies" },
      ];
      await tx.subject.createMany({ data: starterSubjects.map((subject, index) => ({ id: `55000000-0000-4000-8000-${String((schoolIndex + 1) * 100 + index + 1).padStart(12, "0")}`, tenantId: school.id, sectionId: section.id, code: subject.code, name: subject.name })), skipDuplicates: true });
      await tx.enrollment.createMany({ data: Array.from({ length: 12 }, (_, index) => ({ id: `54000000-0000-4000-8000-${String(schoolIndex * 100 + index + 1).padStart(12, "0")}`, tenantId: school.id, sectionId: section.id, studentId: `35000000-0000-4000-8000-${String(schoolIndex * 100 + index + 1).padStart(12, "0")}`, academicYearId: year.id, classId: classRows[index % classRows.length]!.id, status: "ACTIVE" as const })), skipDuplicates: true });
      await tx.parentStudentAccess.createMany({ data: Array.from({ length: 2 }, (_, index) => ({ tenantId: school.id, memberId: parentId, studentId: `35000000-0000-4000-8000-${String(schoolIndex * 100 + index + 1).padStart(12, "0")}`, active: true, resultsEligible: true })), skipDuplicates: true });
    });
  }
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${demoTenantId}, true)`;
    for (const member of demoMembers) await tx.tenantMember.upsert({
      where: { id: member.id },
      create: { ...member, tenantId: demoTenantId, normalizedEmail: member.email, passwordHash: demoPasswordHash, status: "ACTIVE", mustResetPassword: false },
      update: { email: member.email, normalizedEmail: member.email, fullName: member.fullName, passwordHash: demoPasswordHash, role: member.role, status: "ACTIVE", mustResetPassword: false },
    });

    // Fictional academic records make each school-side demo role land in a usable mobile workspace.
    const yearId = "40000000-0000-4000-8000-000000000001";
    const sectionId = "3f000000-0000-4000-8000-000000000001";
    const termId = "41000000-0000-4000-8000-000000000001";
    const classes = [
      { id: "42000000-0000-4000-8000-000000000001", name: "Form 3A", level: "Form 3", position: 1 },
      { id: "42000000-0000-4000-8000-000000000002", name: "Form 4B", level: "Form 4", position: 2 },
    ];
    const subjects = [
      { id: "43000000-0000-4000-8000-000000000001", code: "CS", name: "Computer Science" },
      { id: "43000000-0000-4000-8000-000000000002", code: "MATH", name: "Mathematics" },
    ];
    await tx.academicSection.upsert({ where: { id: sectionId }, create: { id: sectionId, tenantId: demoTenantId, name: "Anglophone Secondary", educationLevel: "SECONDARY", subsystem: "ANGLOPHONE", defaultDocumentLanguage: "en", configurationReviewed: true }, update: { name: "Anglophone Secondary", state: "ACTIVE", configurationReviewed: true } });
    await tx.academicYear.upsert({ where: { id: yearId }, create: { id: yearId, tenantId: demoTenantId, sectionId, name: "2026/2027", startsOn: new Date("2026-09-01T00:00:00.000Z"), endsOn: new Date("2027-07-31T00:00:00.000Z"), active: true }, update: { sectionId, active: true } });
    for (const item of classes) await tx.schoolClass.upsert({ where: { id: item.id }, create: { ...item, tenantId: demoTenantId, sectionId }, update: { name: item.name, level: item.level, sectionId, active: true, position: item.position } });
    await tx.schoolClass.update({ where: { id: classes[0]!.id }, data: { classTeacherId: demoMembers[3]!.id } });
    await tx.academicPeriod.upsert({ where: { id: termId }, create: { id: termId, tenantId: demoTenantId, sectionId, academicYearId: yearId, name: "Term 1", kind: "TERM", position: 1 }, update: { sectionId, name: "Term 1", kind: "TERM", position: 1 } });
    for (const item of subjects) await tx.subject.upsert({ where: { id: item.id }, create: { ...item, tenantId: demoTenantId, sectionId }, update: { code: item.code, name: item.name, sectionId, active: true } });

    const teacherId = demoMembers[3]!.id;
    const offerings = [
      { id: "44000000-0000-4000-8000-000000000001", sectionId, classId: classes[0]!.id, subjectId: subjects[0]!.id, coefficient: 2 },
      { id: "44000000-0000-4000-8000-000000000002", sectionId, classId: classes[1]!.id, subjectId: subjects[0]!.id, coefficient: 2 },
      { id: "44000000-0000-4000-8000-000000000003", sectionId, classId: classes[1]!.id, subjectId: subjects[1]!.id, coefficient: 3 },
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
      await tx.enrollment.upsert({ where: { id: enrollmentId }, create: { id: enrollmentId, tenantId: demoTenantId, sectionId, studentId: item.id, academicYearId: yearId, classId: item.classId, status: "ACTIVE" }, update: { sectionId, classId: item.classId, status: "ACTIVE" } });
      const feeAccountId = `4a000000-0000-4000-8000-${String(1 + learners.indexOf(item)).padStart(12, "0")}`;
      await tx.feeAccount.upsert({ where: { tenantId_studentId_academicYearId: { tenantId: demoTenantId, studentId: item.id, academicYearId: yearId } }, create: { id: feeAccountId, tenantId: demoTenantId, studentId: item.id, academicYearId: yearId, amountDue: 450000, currency: "XAF" }, update: { amountDue: 450000, currency: "XAF" } });
      const paid = [300000, 450000, 150000, 250000, 450000, 0][learners.indexOf(item)]!;
      if (paid > 0) await tx.feePayment.upsert({ where: { tenantId_id: { tenantId: demoTenantId, id: `4b000000-0000-4000-8000-${String(1 + learners.indexOf(item)).padStart(12, "0")}` } }, create: { id: `4b000000-0000-4000-8000-${String(1 + learners.indexOf(item)).padStart(12, "0")}`, tenantId: demoTenantId, accountId: feeAccountId, amount: paid, payerName: `${item.familyName} household`, method: learners.indexOf(item) % 2 ? "MOBILE_MONEY" : "BANK_TRANSFER", reference: `MH-T1-${String(2601 + learners.indexOf(item))}`, recordedBy: demoMembers[4]!.id }, update: { accountId: feeAccountId, amount: paid, payerName: `${item.familyName} household`, method: learners.indexOf(item) % 2 ? "MOBILE_MONEY" : "BANK_TRANSFER", reference: `MH-T1-${String(2601 + learners.indexOf(item))}`, recordedBy: demoMembers[4]!.id, status: "POSTED" } });
    }
    const requests = [
      { id: "4c000000-0000-4000-8000-000000000001", title: "Repair projector in Form 4B classroom", description: "Projector powers on but does not display an image. Needed for lessons this week.", status: "OPEN" as const },
      { id: "4c000000-0000-4000-8000-000000000002", title: "Request additional science laboratory materials", description: "Please review the attached term requirements for practical Biology and Chemistry lessons.", status: "IN_REVIEW" as const },
      { id: "4c000000-0000-4000-8000-000000000003", title: "Replace damaged library shelves", description: "Two shelves need repair before new textbooks are distributed.", status: "RESOLVED" as const },
    ];
    for (const item of requests) await tx.schoolRequest.upsert({ where: { tenantId_id: { tenantId: demoTenantId, id: item.id } }, create: { ...item, tenantId: demoTenantId, createdBy: demoMembers[0]!.id, ...(item.status !== "OPEN" ? { updatedBy: demoMembers[0]!.id } : {}) }, update: { title: item.title, description: item.description, status: item.status, ...(item.status !== "OPEN" ? { updatedBy: demoMembers[0]!.id } : {}) } });
    const assessments = offerings.map((item, index) => ({ id: `47000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, sectionId, offeringId: item.id, name: "Continuous assessment 1" }));
    for (const item of assessments) await tx.assessment.upsert({ where: { id: item.id }, create: { id: item.id, tenantId: demoTenantId, sectionId, periodId: termId, offeringId: item.offeringId, name: item.name, maxMark: 20, position: 1 }, update: { sectionId, periodId: termId, offeringId: item.offeringId, name: item.name, maxMark: 20 } });
    for (let index = 0; index < learners.length; index += 1) {
      const student = learners[index]!;
      const enrollmentId = enrollmentByStudent.get(student.id)!;
      const matchingOfferings = offerings.filter((item) => item.classId === student.classId);
      for (const offering of matchingOfferings) {
        const assessment = assessments[offerings.indexOf(offering)]!;
        const markId = `48000000-0000-4000-8000-${String(index * 3 + offerings.indexOf(offering) + 1).padStart(12, "0")}`;
        const hasScore = (index === 0 && offerings.indexOf(offering) === 0) || (index + offerings.indexOf(offering)) % 3 !== 0;
        await tx.mark.upsert({ where: { tenantId_assessmentId_enrollmentId: { tenantId: demoTenantId, assessmentId: assessment.id, enrollmentId } }, create: { id: markId, tenantId: demoTenantId, sectionId, assessmentId: assessment.id, enrollmentId, score: hasScore ? 11 + ((index * 3) % 9) : null, status: hasScore ? "SCORED" : "MISSING", updatedBy: teacherId }, update: { sectionId, score: hasScore ? 11 + ((index * 3) % 9) : null, status: hasScore ? "SCORED" : "MISSING", updatedBy: teacherId } });
      }
    }
    await tx.parentStudentAccess.upsert({ where: { tenantId_memberId_studentId: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[0]!.id } }, create: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[0]!.id }, update: { active: true } });
    await tx.parentStudentAccess.upsert({ where: { tenantId_memberId_studentId: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[1]!.id } }, create: { tenantId: demoTenantId, memberId: demoMembers[5]!.id, studentId: learners[1]!.id }, update: { active: true } });
    for (const item of classes) {
      const status = item.id === classes[0]!.id ? "PUBLISHED" as const : "DRAFT" as const;
      const run = await tx.resultRun.upsert({ where: { tenantId_periodId_classId: { tenantId: demoTenantId, periodId: termId, classId: item.id } }, create: { id: `49000000-0000-4000-8000-${String(classes.indexOf(item) + 1).padStart(12, "0")}`, tenantId: demoTenantId, sectionId, periodId: termId, classId: item.id, status, version: status === "PUBLISHED" ? 2 : 1, approvedAt: status === "PUBLISHED" ? new Date("2026-12-20T09:00:00.000Z") : null, publishedAt: status === "PUBLISHED" ? new Date("2026-12-22T09:00:00.000Z") : null }, update: { sectionId, status, version: status === "PUBLISHED" ? 2 : 1, approvedAt: status === "PUBLISHED" ? new Date("2026-12-20T09:00:00.000Z") : null, publishedAt: status === "PUBLISHED" ? new Date("2026-12-22T09:00:00.000Z") : null } });
      if (status === "PUBLISHED") {
        const classLearners = learners.filter((learner) => learner.classId === item.id);
        const classAssessments = assessments.filter((assessment) => offerings.find((offering) => offering.id === assessment.offeringId)?.classId === item.id);
        const classMarks = await tx.mark.findMany({ where: { tenantId: demoTenantId, assessmentId: { in: classAssessments.map((assessment) => assessment.id) }, enrollmentId: { in: classLearners.map((learner) => enrollmentByStudent.get(learner.id)!) } } });
        const payload = {
          resultRunId: run.id, version: 2, approvedAt: "2026-12-20T09:00:00.000Z", periodId: termId, classId: item.id,
          assessments: classAssessments.map((assessment) => { const offering = offerings.find((value) => value.id === assessment.offeringId)!; return { id: assessment.id, name: assessment.name, maxMark: 20, weight: 1, subject: subjects.find((subject) => subject.id === offering.subjectId)!, coefficient: offering.coefficient }; }),
          learners: classLearners.map((learner) => { const enrollmentId = enrollmentByStudent.get(learner.id)!; return { enrollmentId, studentId: learner.id, matricule: learner.matricule, fullName: `${learner.givenName} ${learner.familyName}`, marks: classMarks.filter((mark) => mark.enrollmentId === enrollmentId).map((mark) => ({ assessmentId: mark.assessmentId, score: mark.score === null ? null : Number(mark.score), status: mark.status, sourceVersion: mark.version })) }; }),
        };
        const latestSnapshot = await tx.resultSnapshot.findFirst({ where: { tenantId: demoTenantId, resultRunId: run.id }, orderBy: { version: "desc" }, select: { version: true, sectionId: true } });
        const snapshotVersion = latestSnapshot?.sectionId === sectionId ? latestSnapshot.version : (latestSnapshot?.version ?? 1) + 1;
        if (latestSnapshot?.sectionId !== sectionId) await tx.resultSnapshot.create({ data: { tenantId: demoTenantId, sectionId, resultRunId: run.id, version: snapshotVersion, createdBy: demoMembers[1]!.id, payload } });
        if (run.version !== snapshotVersion) await tx.resultRun.update({ where: { id: run.id }, data: { version: snapshotVersion } });
      }
    }
  });
  }
  // Expand every Cameroon demo institution into a realistic, repeatable school workspace.
  // Stable IDs and skipDuplicates make this safe to run again without overwriting school edits.
  const extraGivenNames = ["Nadine", "Félicité", "Armand", "Cédric", "Doris", "Emmanuel", "Flore", "Gisèle", "Hubert", "Inès", "Junior", "Laure", "Mireille", "Norbert", "Odette", "Patrice", "Sandrine", "Thierry", "Valérie", "Yannick", "Abel", "Berthe", "Clovis", "Diane", "Éric", "Françoise", "Guy", "Hélène", "Isidore", "Josiane"];
  const extraFamilyNames = ["Abanda", "Abega", "Agbor", "Akem", "Biloa", "Dikongue", "Etoa", "Fru", "Kamga", "Kotto", "Mbah", "Mbiya", "Meka", "Momo", "Ndongo", "Ngono", "Njie", "Nkwain", "Oben", "Tchinda", "Tchoumi", "Tita", "Wamba", "Yondo", "Zang", "Zobo", "Ateba", "Belinga", "Djoumessi", "Foncha"];
  const staffGivenNames = ["Agnes", "Alain", "Beatrice", "Calvin", "Delphine", "Edwin", "Estelle", "Francis", "Georgette", "Hilaire", "Irène", "Jacques", "Laurette", "Martin", "Nathalie", "Olivier", "Pauline", "Richard", "Solange", "Wilfred"];
  const staffFamilyNames = ["Achu", "Bate", "Ekani", "Fouda", "Gwei", "Ikome", "Kengne", "Leke", "Mabou", "Nana", "Nchinda", "Ngassa", "Nono", "Ojong", "Simo", "Tabe", "Tchinda", "Tene", "Tumi", "Yannou"];
  const curriculum = [
    { code: "ENG", name: "English Language", coefficient: 3 }, { code: "FRE", name: "French", coefficient: 3 },
    { code: "MTH", name: "Mathematics", coefficient: 4 }, { code: "BIO", name: "Biology", coefficient: 2 },
    { code: "CHM", name: "Chemistry", coefficient: 2 }, { code: "PHY", name: "Physics", coefficient: 2 },
    { code: "HIS", name: "History", coefficient: 2 }, { code: "GEO", name: "Geography", coefficient: 2 },
    { code: "ICT", name: "Computer Studies", coefficient: 2 }, { code: "CIV", name: "Citizenship Education", coefficient: 1 },
    { code: "ECO", name: "Economics", coefficient: 2 }, { code: "PHE", name: "Physical and Health Education", coefficient: 1 },
    { code: "LIT", name: "English Literature", coefficient: 2 }, { code: "ACC", name: "Commerce and Accounting", coefficient: 2 },
  ];
  const academicClasses = [
    { name: "Form 1A", level: "Form 1" }, { name: "Form 2A", level: "Form 2" },
    { name: "Form 3A", level: "Form 3" }, { name: "Form 4A", level: "Form 4" },
    { name: "Form 5A", level: "Form 5" }, { name: "Lower Sixth", level: "Lower Sixth" },
  ];
  const schoolYears = [
    { name: "2024/2025", start: "2024-09-02", end: "2025-07-31", active: false },
    { name: "2025/2026", start: "2025-09-01", end: "2026-07-31", active: false },
    { name: "2026/2027", start: "2026-09-01", end: "2027-07-31", active: true },
  ];
  const terms = [
    { name: "Term 1", startMonth: "09-01", endMonth: "12-19" },
    { name: "Term 2", startMonth: "01-05", endMonth: "03-27" },
    { name: "Term 3", startMonth: "04-13", endMonth: "07-31" },
  ];
  const deterministicId = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
  for (let batchStart = 0; batchStart < fixtures.length; batchStart += 2) {
    await Promise.all(fixtures.slice(batchStart, batchStart + 2).map(async (school, batchIndex) => {
    const schoolIndex = batchStart + batchIndex;
    const sectionId = deterministicId("50000000", schoolIndex + 1);
    const adminId = schoolIndex === 0 ? demoMembers[0]!.id : deterministicId("30000000", 100 + schoolIndex * 10);
    const principalId = schoolIndex === 0 ? demoMembers[1]!.id : deterministicId("30000000", 101 + schoolIndex * 10);
    const examsId = schoolIndex === 0 ? demoMembers[2]!.id : deterministicId("30000000", 102 + schoolIndex * 10);
    const bursarId = schoolIndex === 0 ? demoMembers[4]!.id : deterministicId("30000000", 104 + schoolIndex * 10);
    const parentId = schoolIndex === 0 ? demoMembers[5]!.id : deterministicId("30000000", 105 + schoolIndex * 10);
    const teacherIds = [schoolIndex === 0 ? demoMembers[3]!.id : deterministicId("30000000", 103 + schoolIndex * 10)];
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${school.id}, true)`;
      const extraTeachers = Array.from({ length: 7 }, (_, index) => {
        const serial = schoolIndex * 100 + index + 1;
        const givenName = staffGivenNames[(schoolIndex * 3 + index) % staffGivenNames.length]!;
        const familyName = staffFamilyNames[(schoolIndex * 5 + index) % staffFamilyNames.length]!;
        const email = `${school.slug}-teacher-${String(index + 2).padStart(2, "0")}@softtech.local`;
        const id = deterministicId("30100000", serial);
        teacherIds.push(id);
        return { id, tenantId: school.id, email, normalizedEmail: email, fullName: `${givenName} ${familyName}`, passwordHash: demoPasswordHash, role: "TEACHER" as const, status: "ACTIVE" as const, mustResetPassword: false };
      });
      await tx.tenantMember.createMany({ data: extraTeachers, skipDuplicates: true });

      const students = Array.from({ length: 30 }, (_, index) => {
        const serial = schoolIndex * 100 + index + 13;
        const givenName = extraGivenNames[(schoolIndex * 7 + index) % extraGivenNames.length]!;
        const familyName = extraFamilyNames[(schoolIndex * 11 + index) % extraFamilyNames.length]!;
        return { id: deterministicId("35100000", serial), tenantId: school.id, matricule: `${school.code}-${String(index + 13).padStart(4, "0")}`, givenName, familyName, gender: index % 2 === 0 ? "FEMALE" : "MALE" };
      });
      await tx.student.createMany({ data: students, skipDuplicates: true });

      const classData = academicClasses.map((item, index) => ({ id: deterministicId("53100000", schoolIndex * 20 + index + 1), tenantId: school.id, sectionId, name: item.name, level: item.level, position: index + 1, classTeacherId: teacherIds[index % teacherIds.length]! }));
      await tx.schoolClass.createMany({ data: classData, skipDuplicates: true });
      const classRecords = await tx.schoolClass.findMany({ where: { tenantId: school.id, sectionId, name: { in: academicClasses.map((item) => item.name) } }, select: { id: true, name: true } });
      const classIdByName = new Map(classRecords.map((row) => [row.name, row.id]));
      const resolvedClassData = classData.map((row) => ({ ...row, id: classIdByName.get(row.name)! }));
      const allStudents = await tx.student.findMany({ where: { tenantId: school.id }, orderBy: { matricule: "asc" }, select: { id: true, matricule: true, givenName: true, familyName: true } });
      const extraSubjects = curriculum.map((item, index) => ({ id: deterministicId("55100000", schoolIndex * 100 + index + 1), tenantId: school.id, sectionId, code: item.code, name: item.name }));
      await tx.subject.createMany({ data: extraSubjects, skipDuplicates: true });
      const subjectRecords = await tx.subject.findMany({ where: { tenantId: school.id, sectionId, code: { in: curriculum.map((item) => item.code) } }, select: { id: true, code: true } });
      const subjectIdByCode = new Map(subjectRecords.map((row) => [row.code, row.id]));
      const yearRecords: Array<{ id: string; name: string; index: number }> = [];
      for (let yearIndex = 0; yearIndex < schoolYears.length; yearIndex += 1) {
        const spec = schoolYears[yearIndex]!;
        const id = yearIndex === 2 ? deterministicId("51000000", schoolIndex + 1) : deterministicId("51100000", schoolIndex * 10 + yearIndex + 1);
        await tx.academicYear.upsert({
          where: { tenantId_sectionId_name: { tenantId: school.id, sectionId, name: spec.name } },
          create: { id, tenantId: school.id, sectionId, name: spec.name, startsOn: new Date(`${spec.start}T00:00:00.000Z`), endsOn: new Date(`${spec.end}T00:00:00.000Z`), active: spec.active, completedAt: spec.active ? null : new Date(`${spec.end}T23:59:00.000Z`) },
          update: { active: spec.active, startsOn: new Date(`${spec.start}T00:00:00.000Z`), endsOn: new Date(`${spec.end}T00:00:00.000Z`), completedAt: spec.active ? null : new Date(`${spec.end}T23:59:00.000Z`) },
        });
        const year = await tx.academicYear.findUniqueOrThrow({ where: { tenantId_sectionId_name: { tenantId: school.id, sectionId, name: spec.name } }, select: { id: true } });
        yearRecords.push({ id: year.id, name: spec.name, index: yearIndex });
      }

      const enrollmentRows: Array<{ id: string; tenantId: string; sectionId: string; studentId: string; academicYearId: string; classId: string; status: "ACTIVE" }> = [];
      for (const year of yearRecords) for (let studentIndex = 0; studentIndex < allStudents.length; studentIndex += 1) {
        const classRow = academicClasses[studentIndex % academicClasses.length]!;
        const classId = classIdByName.get(classRow.name)!;
        enrollmentRows.push({ id: deterministicId("54100000", schoolIndex * 10000 + year.index * 1000 + studentIndex + 1), tenantId: school.id, sectionId, studentId: allStudents[studentIndex]!.id, academicYearId: year.id, classId, status: "ACTIVE" });
      }
      await tx.enrollment.createMany({ data: enrollmentRows, skipDuplicates: true });
      const persistedEnrollmentRows = await tx.enrollment.findMany({ where: { tenantId: school.id, sectionId, academicYearId: { in: yearRecords.map((year) => year.id) } }, select: { id: true, studentId: true, academicYearId: true, classId: true } });
      await tx.parentStudentAccess.createMany({ data: allStudents.slice(0, 12).map((student) => ({ tenantId: school.id, memberId: parentId, studentId: student.id, active: true, resultsEligible: true })), skipDuplicates: true });

      const offerings = resolvedClassData.flatMap((classRow, classIndex) => curriculum.map((subject, subjectIndex) => ({ id: deterministicId("56100000", schoolIndex * 1000 + classIndex * curriculum.length + subjectIndex + 1), tenantId: school.id, sectionId, classId: classRow.id, subjectId: subjectIdByCode.get(subject.code)!, teacherId: teacherIds[(classIndex * 3 + subjectIndex) % teacherIds.length]!, coefficient: subject.coefficient, maxMark: 20 })));
      await tx.subjectOffering.createMany({ data: offerings, skipDuplicates: true });

      let globalPeriod = 0;
      for (const year of yearRecords) for (let termIndex = 0; termIndex < terms.length; termIndex += 1) {
        const term = terms[termIndex]!;
        const termNumber = year.index * 3 + termIndex + 1;
        const periodId = year.index === 2 && termIndex === 0 ? deterministicId("52000000", schoolIndex + 1) : deterministicId("52100000", schoolIndex * 100 + termNumber);
        const yearNumber = Number(year.name.slice(0, 4));
        const termStartYear = termIndex === 0 ? yearNumber : yearNumber + 1;
        const startDate = `${termStartYear}-${term.startMonth}`;
        const endDate = `${termStartYear}-${term.endMonth}`;
        await tx.academicPeriod.upsert({ where: { id: periodId }, create: { id: periodId, tenantId: school.id, sectionId, academicYearId: year.id, name: term.name, kind: "TERM", position: termIndex + 1, startsOn: new Date(`${startDate}T00:00:00.000Z`), endsOn: new Date(`${endDate}T00:00:00.000Z`) }, update: { sectionId, academicYearId: year.id, name: term.name, kind: "TERM", position: termIndex + 1, startsOn: new Date(`${startDate}T00:00:00.000Z`), endsOn: new Date(`${endDate}T00:00:00.000Z`) } });
        const assessmentRows = offerings.flatMap((offering, offeringIndex) => [1, 2].map((sequence) => ({ id: deterministicId("57100000", schoolIndex * 10000 + termNumber * 1000 + offeringIndex * 2 + sequence), tenantId: school.id, sectionId, periodId, offeringId: offering.id, name: sequence === 1 ? "Class test" : "End of term examination", maxMark: 20, weight: sequence === 1 ? 0.4 : 0.6, position: sequence })));
        await tx.assessment.createMany({ data: assessmentRows, skipDuplicates: true });
        const periodEnrollments = persistedEnrollmentRows.filter((row) => row.academicYearId === year.id);
        const marks = termIndex === 0 ? assessmentRows.flatMap((assessment, assessmentIndex) => {
          const offering = offerings.find((item) => item.id === assessment.offeringId)!;
          return periodEnrollments.filter((enrollment) => enrollment.classId === offering.classId).map((enrollment, learnerIndex) => {
            const markNumber = schoolIndex * 1_000_000 + termNumber * 100_000 + assessmentIndex * 100 + learnerIndex + 1;
            const absent = (learnerIndex + assessmentIndex + termNumber) % 29 === 0;
            const score = 8 + ((learnerIndex * 7 + assessmentIndex * 3 + termNumber) % 13);
            return { id: deterministicId("58100000", markNumber), tenantId: school.id, sectionId, assessmentId: assessment.id, enrollmentId: enrollment.id, score: absent ? null : score, status: absent ? "ABSENT" as const : "SCORED" as const, updatedBy: offering.teacherId! };
          });
        }) : [];
        await tx.resultRun.updateMany({ where: { tenantId: school.id, periodId, classId: { in: resolvedClassData.map((item) => item.id) }, status: { in: ["SUBMITTED", "REVIEWED", "APPROVED", "PUBLISHED"] } }, data: { status: "DRAFT", approvedAt: null, publishedAt: null, approvedBy: null, version: 1 } });
        await tx.mark.createMany({ data: marks, skipDuplicates: true });
        const isPublished = termIndex === 0;
        const status = isPublished ? "PUBLISHED" as const : "DRAFT" as const;
        const resultRuns: Array<{ id: string; tenantId: string; sectionId: string; periodId: string; classId: string; status: typeof status; version: number; approvedAt: Date | null; publishedAt: Date | null; approvedBy: string | null }> = [];
        const snapshots: Array<{ id: string; tenantId: string; sectionId: string; resultRunId: string; version: number; createdBy: string; payload: object }> = [];
        for (let classIndex = 0; classIndex < resolvedClassData.length; classIndex += 1) {
          const classRow = resolvedClassData[classIndex]!;
          const runId = deterministicId("59100000", schoolIndex * 1000 + termNumber * 10 + classIndex + 1);
          const publishedAt = isPublished ? new Date(`${endDate}T15:00:00.000Z`) : null;
          resultRuns.push({ id: runId, tenantId: school.id, sectionId, periodId, classId: classRow.id, status: "DRAFT", version: 1, approvedAt: null, publishedAt: null, approvedBy: null });
          if (isPublished) {
            const learnersInClass = periodEnrollments.filter((row) => row.classId === classRow.id);
            const classAssessments = assessmentRows.filter((item) => offerings.find((offering) => offering.id === item.offeringId)?.classId === classRow.id);
            const classMarks = marks.filter((item) => classAssessments.some((assessment) => assessment.id === item.assessmentId) && learnersInClass.some((enrollment) => enrollment.id === item.enrollmentId));
            const payload = {
              resultRunId: runId, version: 1, periodId, classId: classRow.id, school: school.name, academicYear: year.name,
              assessments: classAssessments.map((assessment) => { const offering = offerings.find((item) => item.id === assessment.offeringId)!; const subject = curriculum.find((item) => subjectIdByCode.get(item.code) === offering.subjectId)!; return { id: assessment.id, name: assessment.name, maxMark: 20, weight: Number(assessment.weight), subject: { code: subject.code, name: subject.name }, coefficient: offering.coefficient }; }),
              learners: learnersInClass.map((enrollment) => { const student = allStudents.find((item) => item.id === enrollment.studentId)!; return { enrollmentId: enrollment.id, studentId: student.id, matricule: student.matricule, fullName: `${student.givenName} ${student.familyName}`, marks: classMarks.filter((mark) => mark.enrollmentId === enrollment.id).map((mark) => ({ assessmentId: mark.assessmentId, score: mark.score, status: mark.status })) }; }),
            };
            snapshots.push({ id: deterministicId("5a100000", schoolIndex * 1000 + termNumber * 10 + classIndex + 1), tenantId: school.id, sectionId, resultRunId: runId, version: 1, createdBy: examsId, payload });
          }
        }
        await tx.resultRun.createMany({ data: resultRuns, skipDuplicates: true });
        await tx.resultSnapshot.createMany({ data: snapshots, skipDuplicates: true });
        if (isPublished) await tx.resultRun.updateMany({ where: { tenantId: school.id, id: { in: resultRuns.map((run) => run.id) }, status: "DRAFT" }, data: { status: "PUBLISHED", approvedAt: new Date(`${endDate}T14:00:00.000Z`), publishedAt: new Date(`${endDate}T15:00:00.000Z`), approvedBy: principalId, version: 1 } });
        globalPeriod += 1;
      }
      process.stdout.write(`Loaded ${school.name}: ${extraTeachers.length} extra teachers, ${students.length} extra learners, ${schoolYears.length} years, nine terms, ${offerings.length} offerings.\n`);
    }, { maxWait: 30_000, timeout: 240_000 });
    }));
  }
  process.stdout.write("Seeded Cameroon school communities with staff, learners, classes, subjects, multiple years and terms, marks, and published report snapshots.\n");
} finally { await db.$disconnect(); }
