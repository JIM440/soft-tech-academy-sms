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

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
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
];

try {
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
  const roleProfiles = [
    { role: "SCHOOL_ADMIN" as const, label: "administrator", person: "School Administrator" },
    { role: "PRINCIPAL" as const, label: "principal", person: "School Principal" },
    { role: "EXAM_OFFICER" as const, label: "exams", person: "Examination Officer" },
    { role: "TEACHER" as const, label: "teacher", person: "Class Teacher" },
    { role: "BURSAR" as const, label: "bursar", person: "School Bursar" },
    { role: "PARENT" as const, label: "parent", person: "Parent Account" },
  ];
  for (let schoolIndex = 1; schoolIndex < fixtures.length; schoolIndex += 1) {
    const school = fixtures[schoolIndex]!;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${school.id}, true)`;
      for (let roleIndex = 0; roleIndex < roleProfiles.length; roleIndex += 1) {
        const profile = roleProfiles[roleIndex]!;
        const memberId = `30000000-0000-4000-8000-${String(100 + schoolIndex * 10 + roleIndex).padStart(12, "0")}`;
        const email = `${school.slug}-${profile.label}@softtech.local`;
        const fullName = `${school.name} ${profile.person}`;
        await tx.tenantMember.upsert({
          where: { id: memberId },
          create: { id: memberId, tenantId: school.id, email, normalizedEmail: email, fullName, passwordHash: demoPasswordHash, role: profile.role, status: "ACTIVE", mustResetPassword: false },
          update: { email, normalizedEmail: email, fullName, passwordHash: demoPasswordHash, role: profile.role, status: "ACTIVE", mustResetPassword: false },
        });
      }
      for (let studentIndex = 1; studentIndex <= 12; studentIndex += 1) {
        const studentId = `35000000-0000-4000-8000-${String(schoolIndex * 100 + studentIndex).padStart(12, "0")}`;
        await tx.student.upsert({
          where: { id: studentId },
          create: { id: studentId, tenantId: school.id, matricule: `${school.code}-${String(studentIndex).padStart(4, "0")}`, givenName: ["Aline", "Brice", "Chantal", "David", "Esther", "Fabrice", "Grace", "Herve", "Irene", "Joel", "Karen", "Loic"][studentIndex - 1]!, familyName: ["Manga", "Njoya", "Ewane", "Fonjong", "Tambe", "Asong", "Nkem", "Mballa", "Talla", "Fokam", "Mbarga", "Atangana"][studentIndex - 1]! },
          update: { matricule: `${school.code}-${String(studentIndex).padStart(4, "0")}` },
        });
      }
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
  process.stdout.write("Seeded ten institution listings, six school-role accounts and twelve students per school, plus section-reviewed academic records with a published parent report for Mount Horizon College.\n");
} finally { await db.$disconnect(); }
