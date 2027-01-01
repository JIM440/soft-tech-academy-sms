import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config({ path: ["../../.env", ".env"] });

const allowRemoteNeonMigration = process.env.V2_MIGRATE_REMOTE === "true";
const rawUrl = process.env.DATABASE_URL_V2 ?? (allowRemoteNeonMigration ? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL : undefined);
if (!rawUrl) {
  throw new Error("Set DATABASE_URL_V2 for local softtech_sms_v2, or explicitly enable the one-command remote Neon migration.");
}

const url = new URL(rawUrl);
const isLocalHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
const databaseName = decodeURIComponent(url.pathname.slice(1));
const isLocalV2Target = isLocalHost && databaseName === "softtech_sms_v2";
const poolerHost = "ep-solitary-union-bogeghjl-pooler.c-11.us-east-2.aws.neon.tech";
const directHost = poolerHost.replace("-pooler.", ".");
const isExplicitRemoteTarget = allowRemoteNeonMigration && [poolerHost, directHost].includes(url.hostname) && databaseName === "neondb";
if (!isLocalV2Target && !isExplicitRemoteTarget) {
  throw new Error("V2 migrations are restricted to local softtech_sms_v2; remote migration requires V2_MIGRATE_REMOTE=true and the configured Neon neondb target.");
}

export default defineConfig({
  schema: "prisma/schema.v2.prisma",
  migrations: { path: "prisma/migrations-v2" },
  datasource: { url: rawUrl },
});
