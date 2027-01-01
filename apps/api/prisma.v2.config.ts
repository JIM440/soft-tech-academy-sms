import { defineConfig } from "prisma/config";

const rawUrl = process.env.DATABASE_URL_V2;
if (!rawUrl) {
  throw new Error("DATABASE_URL_V2 must target the new local softtech_sms_v2 database.");
}

const url = new URL(rawUrl);
const isLocalHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
if (!isLocalHost || decodeURIComponent(url.pathname.slice(1)) !== "softtech_sms_v2") {
  throw new Error("V2 migrations are restricted to the local softtech_sms_v2 database.");
}

export default defineConfig({
  schema: "prisma/schema.v2.prisma",
  migrations: { path: "prisma/migrations-v2" },
  datasource: { url: rawUrl },
});
