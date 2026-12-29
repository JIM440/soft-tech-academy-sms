import assert from "node:assert/strict";
import test from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { AuthService } from "../src/auth.service.js";
import { PrismaService } from "../src/prisma.service.js";

async function createAuthService(options: { token?: string; expired?: boolean; revoked?: boolean } = {}) {
  const refreshToken = options.token ?? "refresh-token";
  const refreshTokenHash = await argon2.hash(refreshToken);
  const calls: { updateMany?: { where: Record<string, unknown>; data: Record<string, unknown> }; revokeCount: number } = { revokeCount: 0 };
  const session = {
    id: "session-1",
    tenantId: "tenant-1",
    memberId: "member-1",
    revokedAt: options.revoked ? new Date() : null,
    expiresAt: options.expired ? new Date(Date.now() - 1000) : new Date(Date.now() + 86_400_000),
    refreshTokenHash,
    member: { id: "member-1", fullName: "Demo User", email: "demo@example.test", role: "SCHOOL_ADMIN", version: 1, status: "ACTIVE" },
    tenant: { status: "ACTIVE" },
  };
  const prisma = {
    tenant: { findUnique: async () => ({ id: "tenant-1", status: "ACTIVE" }) },
    withTenant: async (_tenantId: string, callback: (tx: unknown) => unknown) => callback({
      authSession: {
        findUnique: async () => session,
        updateMany: async (input: { where: Record<string, unknown>; data: Record<string, unknown> }) => { calls.updateMany = input; return { count: 1 }; },
        update: async () => { calls.revokeCount += 1; },
      },
    }),
  } as unknown as PrismaService;
  const jwt = { signAsync: async () => "access-token" } as unknown as JwtService;
  return { service: new AuthService(prisma, jwt), calls, refreshToken, refreshTokenHash };
}

test("refresh rotates the token and renews the session for 20 days", async () => {
  const { service, calls, refreshToken, refreshTokenHash } = await createAuthService();
  const before = Date.now();
  const result = await service.refresh("demo-school", "session-1", refreshToken);
  const expiresAt = calls.updateMany?.data.expiresAt;
  assert.equal(result.accessToken, "access-token");
  assert.equal(result.expiresIn, 600);
  assert.equal(typeof calls.updateMany?.data.refreshTokenHash, "string");
  assert.notEqual(calls.updateMany?.data.refreshTokenHash, refreshToken);
  assert.ok(expiresAt instanceof Date);
  assert.ok(expiresAt.getTime() >= before + 20 * 86_400_000 - 1000);
  const where = calls.updateMany?.where;
  assert.equal(where?.id, "session-1");
  assert.equal(where?.tenantId, "tenant-1");
  assert.equal(where?.revokedAt, null);
  const expiresFilter = where?.expiresAt as { gt?: unknown } | undefined;
  assert.ok(expiresFilter?.gt instanceof Date);
  assert.equal(where?.refreshTokenHash, refreshTokenHash);
});

test("expired or revoked sessions cannot refresh", async () => {
  for (const options of [{ expired: true }, { revoked: true }]) {
    const { service } = await createAuthService(options);
    await assert.rejects(service.refresh("demo-school", "session-1", "refresh-token"), UnauthorizedException);
  }
});

test("an invalid refresh token does not revoke a valid session", async () => {
  const { service, calls } = await createAuthService();
  await assert.rejects(service.refresh("demo-school", "session-1", "wrong-token"), UnauthorizedException);
  assert.equal(calls.revokeCount, 0);
});
