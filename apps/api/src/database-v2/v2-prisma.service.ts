import { randomUUID } from "node:crypto";
import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma-v2/client.js";
import type { Prisma } from "../generated/prisma-v2/client.js";

function v2ConnectionString() {
  const allowRemoteApi = process.env.V2_API_REMOTE === "true";
  const connectionString = process.env.DATABASE_URL_V2
    ?? (allowRemoteApi ? process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL : undefined);
  if (!connectionString) throw new Error("Set DATABASE_URL_V2 for local softtech_sms_v2, or enable V2_API_REMOTE=true for the configured Neon neondb target.");

  const url = new URL(connectionString);
  const isLocalHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
  const databaseName = decodeURIComponent(url.pathname.slice(1));
  const isLocalV2Target = isLocalHost && databaseName === "softtech_sms_v2";
  const poolerHost = "ep-solitary-union-bogeghjl-pooler.c-11.us-east-2.aws.neon.tech";
  const directHost = poolerHost.replace("-pooler.", ".");
  const isExplicitRemoteTarget = allowRemoteApi && [poolerHost, directHost].includes(url.hostname) && databaseName === "neondb";
  if (!isLocalV2Target && !isExplicitRemoteTarget) {
    throw new Error("V2 API connections are restricted to local softtech_sms_v2; remote runtime access requires V2_API_REMOTE=true and the configured Neon neondb target.");
  }
  return connectionString;
}

@Injectable()
export class V2PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: v2ConnectionString() }) });
  }

  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }

  async withSchool<T>(schoolId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${schoolId}, true)`;
      return operation(tx);
    });
  }

  async withNewSchool<T>(operation: (tx: Prisma.TransactionClient, schoolId: string) => Promise<T>): Promise<T> {
    const schoolId = randomUUID();
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${schoolId}, true)`;
      return operation(tx, schoolId);
    });
  }

  async withPlatformAdmin<T>(platformAdminId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.platform_admin_id', ${platformAdminId}, true)`;
      return operation(tx);
    });
  }

  async withPlatformAdminSerializable<T>(platformAdminId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.platform_admin_id', ${platformAdminId}, true)`;
      return operation(tx);
    }, { isolationLevel: "Serializable" });
  }

  async withSchoolSerializable<T>(schoolId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${schoolId}, true)`;
      return operation(tx);
    }, { isolationLevel: "Serializable" });
  }

  /** Keeps existing tenant-scoped service call sites intact during the staged model rename. */
  async withTenant<T>(tenantId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.withSchool(tenantId, operation);
  }

  /** Tenant-scoped serializable compatibility helper for migration-sensitive workflows. */
  async withTenantSerializable<T>(tenantId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.withSchoolSerializable(tenantId, operation);
  }
}
