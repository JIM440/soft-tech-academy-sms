import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config({ path: ["../../.env", ".env"] });

const directUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!directUrl) throw new Error("DIRECT_URL or DATABASE_URL_UNPOOLED is required for Prisma migrations.");
const migrationUrl = new URL(directUrl);
migrationUrl.searchParams.delete("channel_binding");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: migrationUrl.toString() },
});
