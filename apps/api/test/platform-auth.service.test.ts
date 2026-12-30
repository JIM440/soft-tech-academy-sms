import assert from "node:assert/strict";
import test from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { createHmac } from "node:crypto";
import { PlatformAuthService } from "../src/platform-auth.service.js";
import { PrismaService } from "../src/prisma.service.js";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function totp(secret: string, time = Date.now()) {
  let bits = 0; let value = 0; const bytes: number[] = [];
  for (const char of secret) { value = (value << 5) | alphabet.indexOf(char); bits += 5; if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(time / 30_000)));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function fixture() {
  const priorSecret = process.env.JWT_ACCESS_SECRET;
  process.env.JWT_ACCESS_SECRET = "test-mfa-encryption-secret-0123456789";
  const passwordHash = await argon2.hash("secure-test-password");
  const calls: { updates: Record<string, unknown>[]; audits: unknown[] } = { updates: [], audits: [] };
  const identity = { id: "operator-1", email: "ops@example.test", fullName: "Operations User", role: "SUPER_ADMIN", active: true, passwordHash, mfaSecretEncrypted: null, mfaRecoveryCodeHashes: [] as string[], mfaRequired: true };
  const updateIdentity = async (input: { where?: { mfaRecoveryCodeHashes?: { has?: string } }; data: Record<string, unknown> }) => {
    if (input.where?.mfaRecoveryCodeHashes?.has && !identity.mfaRecoveryCodeHashes.includes(input.where.mfaRecoveryCodeHashes.has)) return { count: 0 };
    calls.updates.push(input.data);
    if (input.data.mfaRecoveryCodeHashes && typeof input.data.mfaRecoveryCodeHashes === "object" && "set" in input.data.mfaRecoveryCodeHashes) identity.mfaRecoveryCodeHashes = (input.data.mfaRecoveryCodeHashes as { set: string[] }).set;
    else Object.assign(identity, input.data);
    return { count: 1 };
  };
  const auditCreate = async (input: unknown) => { calls.audits.push(input); return input; };
  const prisma = {
    platformIdentity: {
      findUnique: async () => identity,
      updateMany: updateIdentity,
    },
    platformAuditEvent: { create: auditCreate },
    platformAuthSession: { create: async () => ({ id: "platform-session-1" }) },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({ platformIdentity: { updateMany: updateIdentity }, platformAuditEvent: { create: auditCreate } }),
  } as unknown as PrismaService;
  const service = new PlatformAuthService(prisma, { signAsync: async () => "access-token" } as unknown as JwtService);
  return { service, calls, restore: () => { if (priorSecret === undefined) delete process.env.JWT_ACCESS_SECRET; else process.env.JWT_ACCESS_SECRET = priorSecret; } };
}

test("MFA setup returns a pending secret without enrolling it", async () => {
  const { service, calls, restore } = await fixture();
  try {
    const result = await service.setupMfa({ email: "ops@example.test", password: "secure-test-password" });
    assert.match(result.secret, /^[A-Z2-7]{32}$/);
    assert.match(result.otpauthUri, /^otpauth:\/\/totp\//);
    assert.equal(calls.updates.length, 0);
    assert.equal(calls.audits.length, 0);
  } finally { restore(); }
});

test("MFA setup persists the secret only after a valid authenticator code", async () => {
  const { service, calls, restore } = await fixture();
  try {
    const pending = await service.setupMfa({ email: "ops@example.test", password: "secure-test-password" });
    const invalidCode = totp(pending.secret, Date.now() + 5 * 60_000);
    await assert.rejects(service.setupMfa({ email: "ops@example.test", password: "secure-test-password", secret: pending.secret, code: invalidCode }), UnauthorizedException);
    assert.equal(calls.updates.length, 0);
    const enrollment = await service.setupMfa({ email: "ops@example.test", password: "secure-test-password", secret: pending.secret, code: totp(pending.secret) });
    assert.equal(enrollment.enrolled, true);
    assert.equal(enrollment.recoveryCodes.length, 10);
    assert.match(enrollment.recoveryCodes[0]!, /^\d{6}-\d{6}$/);
    assert.equal(calls.updates.length, 1);
    assert.equal(calls.updates[0]?.mfaRequired, true);
    assert.equal(typeof calls.updates[0]?.mfaSecretEncrypted, "string");
    assert.notEqual(calls.updates[0]?.mfaSecretEncrypted, pending.secret);
    assert.equal(Array.isArray(calls.updates[0]?.mfaRecoveryCodeHashes), true);
    assert.equal((calls.updates[0]?.mfaRecoveryCodeHashes as string[]).length, 10);
    assert.equal(JSON.stringify(calls.updates[0]?.mfaRecoveryCodeHashes).includes(pending.secret), false);
    assert.equal(calls.audits.length, 1);
    const recoveryCode = enrollment.recoveryCodes[0]!;
    const signedIn = await service.signIn({ email: "ops@example.test", password: "secure-test-password", code: recoveryCode });
    assert.equal(signedIn.accessToken, "access-token");
    await assert.rejects(service.signIn({ email: "ops@example.test", password: "secure-test-password", code: recoveryCode }), UnauthorizedException);
  } finally { restore(); }
});
