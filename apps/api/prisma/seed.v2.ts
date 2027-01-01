import * as argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma-v2/client.js";

const connectionString = process.env.DATABASE_URL_V2;
if (!connectionString) throw new Error("DATABASE_URL_V2 must target the new local softtech_sms_v2 database.");
const target = new URL(connectionString);
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(target.hostname) || decodeURIComponent(target.pathname.slice(1)) !== "softtech_sms_v2") {
  throw new Error("V2 seed is restricted to the local softtech_sms_v2 database.");
}
if (process.env.SEED_V2 !== "true" || process.env.NODE_ENV === "production") {
  throw new Error("V2 bootstrap is disabled. Set SEED_V2=true in the isolated non-production environment.");
}

const schoolSlug = process.env.V2_SCHOOL_SLUG?.trim().toLowerCase();
const schoolId = process.env.V2_SCHOOL_ID?.trim();
const schoolCode = process.env.V2_SCHOOL_CODE?.trim().toUpperCase();
const schoolName = process.env.V2_SCHOOL_NAME?.trim();
const schoolTown = process.env.V2_SCHOOL_TOWN?.trim();
const schoolRegion = process.env.V2_SCHOOL_REGION?.trim();
const schoolDivision = process.env.V2_SCHOOL_DIVISION?.trim();
const schoolAdminEmail = process.env.V2_SCHOOL_ADMIN_EMAIL?.trim().toLowerCase();
const schoolAdminName = process.env.V2_SCHOOL_ADMIN_NAME?.trim();
const schoolAdminPassword = process.env.V2_SCHOOL_ADMIN_PASSWORD;
const platformAdminEmail = process.env.V2_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
const platformAdminName = process.env.V2_PLATFORM_ADMIN_NAME?.trim();
const platformAdminPassword = process.env.V2_PLATFORM_ADMIN_PASSWORD;

if (!schoolSlug || !schoolId || !schoolCode || !schoolName || !schoolTown || !schoolRegion || !schoolDivision || !schoolAdminEmail || !schoolAdminName || !schoolAdminPassword ||
    !platformAdminEmail || !platformAdminName || !platformAdminPassword ||
    schoolAdminPassword.length < 12 || platformAdminPassword.length < 12) {
  throw new Error("Set V2 school and platform admin fixture values with passwords of at least 12 characters.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 2 }) });
try {
  const [schoolHash, platformHash] = await Promise.all([
    argon2.hash(schoolAdminPassword, { type: argon2.argon2id }),
    argon2.hash(platformAdminPassword, { type: argon2.argon2id }),
  ]);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${schoolId}, true)`;
    const school = await tx.school.upsert({
      where: { slug: schoolSlug },
      create: {
        id: schoolId,
        code: schoolCode,
        slug: schoolSlug,
        name: schoolName,
        town: schoolTown,
        region: schoolRegion,
        division: schoolDivision,
        status: "ACTIVE",
      },
      update: {},
      select: { id: true },
    });
    if (school.id !== schoolId) throw new Error("V2 school fixture slug is already bound to another school ID.");
    await tx.schoolUser.upsert({
      where: { schoolId_normalizedEmail: { schoolId: school.id, normalizedEmail: schoolAdminEmail } },
      create: {
        schoolId: school.id,
        email: schoolAdminEmail,
        normalizedEmail: schoolAdminEmail,
        fullName: schoolAdminName,
        passwordHash: schoolHash,
        role: "SCHOOL_ADMIN",
        mustResetPassword: true,
      },
      update: {},
    });
  });

  await db.platformAdmin.upsert({
    where: { email: platformAdminEmail },
    create: {
      email: platformAdminEmail,
      fullName: platformAdminName,
      passwordHash: platformHash,
      role: "SUPER_ADMIN",
    },
    update: {},
  });
} finally {
  await db.$disconnect();
}
