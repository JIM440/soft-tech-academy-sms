import dotenv from "dotenv";
import * as argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

dotenv.config({ path: ["../../.env", ".env"] });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLocaleLowerCase("en-US");
const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!email || !fullName || !password || password.length < 16) {
  throw new Error("Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME, and a unique BOOTSTRAP_ADMIN_PASSWORD of at least 16 characters in the controlled environment.");
}
const directUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!directUrl) throw new Error("DIRECT_URL or DATABASE_URL_UNPOOLED is required for controlled bootstrap.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: directUrl }) });
try {
  const existing = await db.platformIdentity.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new Error("A platform identity with that email already exists. Bootstrap does not change existing credentials.");
  await db.platformIdentity.create({ data: { email, fullName, passwordHash: await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }), mfaRequired: true } });
  process.stdout.write("Created the first platform identity with MFA required. Sign in to the separate platform admin app and enroll an authenticator on first use. Remove the bootstrap environment variables after provisioning.\n");
} finally { await db.$disconnect(); }
