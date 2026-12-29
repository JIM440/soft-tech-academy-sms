import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException, ForbiddenException, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { SchoolJwtGuard, type SchoolRequest } from "../src/auth.guard.js";
import { MobileController } from "../src/mobile.controller.js";
import { InstitutionExportController } from "../src/institution-export.controller.js";
import { ResultWorkflowController } from "../src/result-workflow.controller.js";

type GuardOptions = {
  token?: string;
  claims?: Record<string, unknown>;
  verifyError?: Error;
  session?: { id: string; member: { version: number; role: string } } | null;
  coverage?: { id: string } | null;
  url?: string;
};

function makeGuard(options: GuardOptions = {}) {
  const calls: { tenantId?: string; where?: Record<string, unknown> }[] = [];
  const request: SchoolRequest = {
    headers: options.token === undefined ? {} : { authorization: `Bearer ${options.token}` },
    url: options.url ?? "/v1/mobile/overview",
  };
  const jwt = {
    verifyAsync: async () => {
      if (options.verifyError) throw options.verifyError;
      return options.claims ?? { sub: "staff@example.test", sid: "session-1", tenantId: "tenant-1", memberId: "member-1", role: "TEACHER", aud: "school", version: 3 };
    },
  };
  const prisma = {
    withTenant: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      calls.push({ tenantId });
      return callback({ authSession: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ where }); return options.session === undefined ? { id: "session-1", member: { version: 3, role: "TEACHER" } } : options.session; } } });
    },
    platformSubscription: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { calls.push({ where }); return options.coverage === undefined ? { id: "sub-1" } : options.coverage; } },
  };
  const guard = new SchoolJwtGuard(jwt as never, prisma as never);
  const context = { switchToHttp: () => ({ getRequest: () => request }) } as never;
  return { guard, context, request, calls };
}

test("rejects requests without a bearer token", async () => {
  const { guard, context } = makeGuard();
  await assert.rejects(guard.canActivate(context), (error) => error instanceof UnauthorizedException);
});

test("loads the live session under the token tenant and uses the current database role", async () => {
  const { guard, context, request, calls } = makeGuard({ token: "valid" });
  assert.equal(await guard.canActivate(context), true);
  assert.equal(request.principal?.tenantId, "tenant-1");
  assert.equal(request.principal?.role, "TEACHER");
  assert.equal(calls[0]?.tenantId, "tenant-1");
  assert.deepEqual(calls[1]?.where, {
    id: "session-1", tenantId: "tenant-1", memberId: "member-1", revokedAt: null,
    expiresAt: calls[1]?.where?.expiresAt,
    member: { status: "ACTIVE" }, tenant: { status: "ACTIVE" },
  });
});

test("rejects stale role versions and revoked sessions", async () => {
  const stale = makeGuard({ token: "valid", session: { id: "session-1", member: { version: 2, role: "PRINCIPAL" } } });
  await assert.rejects(stale.guard.canActivate(stale.context), (error) => error instanceof UnauthorizedException);
  const revoked = makeGuard({ token: "valid", session: null });
  await assert.rejects(revoked.guard.canActivate(revoked.context), (error) => error instanceof UnauthorizedException);
});

test("blocks uncovered tenants except account recovery and agreement routes", async () => {
  const blocked = makeGuard({ token: "valid", coverage: null });
  await assert.rejects(blocked.guard.canActivate(blocked.context), (error) => error instanceof ForbiddenException);
  for (const url of ["/v1/auth/school/me", "/v1/auth/school/logout", "/v1/school-workspace/agreements"]) {
    const allowed = makeGuard({ token: "valid", coverage: null, url });
    assert.equal(await allowed.guard.canActivate(allowed.context), true, url);
  }
});

test("rejects a token that fails JWT verification", async () => {
  const { guard, context } = makeGuard({ token: "wrong-audience", verifyError: new Error("jwt audience invalid") });
  await assert.rejects(guard.canActivate(context), (error) => error instanceof UnauthorizedException);
});

test("student import validates class and year in the actor tenant before writes", async () => {
  const lookupCalls: { model: string; where: Record<string, unknown> }[] = [];
  let writeTransactionStarted = false;
  const prisma = {
    withTenant: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      assert.equal(tenantId, "tenant-1");
      return callback({
        student: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { lookupCalls.push({ model: "student", where }); return null; } },
        schoolClass: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { lookupCalls.push({ model: "class", where }); return null; } },
        academicYear: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { lookupCalls.push({ model: "year", where }); return null; } },
      });
    },
    withTenantSerializable: async () => { writeTransactionStarted = true; throw new Error("Invalid import must not write"); },
  };
  const controller = new MobileController(prisma as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "SCHOOL_ADMIN", email: "admin@example.test" } } as SchoolRequest;
  const response = await controller.importStudents(request, { dryRun: false, rows: [{ givenName: "Ari", familyName: "Learner", matricule: "A-1", sectionId: "00000000-0000-4000-8000-000000000001", classId: "00000000-0000-4000-8000-000000000002", academicYearId: "00000000-0000-4000-8000-000000000003" }] });
  assert.equal(response.data.importedRows, 0);
  assert.equal(response.data.issues.length, 1);
  assert.match(response.data.issues[0]!.message, /must belong to the selected section/);
  assert.equal(writeTransactionStarted, false);
  assert.ok(lookupCalls.every(({ where }) => where.tenantId === "tenant-1"));
});

test("student import commits validated rows inside the actor tenant transaction", async () => {
  const writes: string[] = [];
  const tenantCalls: string[] = [];
  const prisma = {
    withTenant: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      tenantCalls.push(tenantId);
      return callback({ student: { findFirst: async () => null }, schoolClass: { findFirst: async () => ({ id: "class-1" }) }, academicYear: { findFirst: async () => ({ id: "year-1" }) } });
    },
    withTenantSerializable: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      tenantCalls.push(tenantId);
      return callback({ student: { create: async ({ data }: { data: { tenantId: string } }) => { writes.push(`student:${data.tenantId}`); return { id: "student-1" }; } }, enrollment: { create: async ({ data }: { data: { tenantId: string } }) => { writes.push(`enrollment:${data.tenantId}`); } }, auditEvent: { create: async ({ data }: { data: { tenantId: string } }) => { writes.push(`audit:${data.tenantId}`); } } });
    },
  };
  const controller = new MobileController(prisma as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "SCHOOL_ADMIN", email: "admin@example.test" } } as SchoolRequest;
  const response = await controller.importStudents(request, { dryRun: false, rows: [{ givenName: "Ari", familyName: "Learner", matricule: "A-2", sectionId: "00000000-0000-4000-8000-000000000001", classId: "00000000-0000-4000-8000-000000000002", academicYearId: "00000000-0000-4000-8000-000000000003" }] });
  assert.equal(response.data.importedRows, 1);
  assert.equal(response.data.issues.length, 0);
  assert.deepEqual(tenantCalls, ["tenant-1", "tenant-1"]);
  assert.deepEqual(writes, ["student:tenant-1", "enrollment:tenant-1", "audit:tenant-1"]);
});

test("offline mark synchronization reports locked result runs as conflicts and makes no writes", async () => {
  let markWrites = 0;
  const prisma = {
    withTenantSerializable: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      assert.equal(tenantId, "tenant-1");
      return callback({
        assessment: { findFirst: async () => ({ maxMark: 20, sectionId: "section-1", periodId: "period-1", offering: { classId: "class-1", teacherId: "member-1", sectionId: "section-1" } }) },
        enrollment: { findFirst: async () => ({ sectionId: "section-1", classId: "class-1", academicYearId: "year-1" }) },
        syncOperation: { findUnique: async () => null },
        gradingPolicy: { findFirst: async () => ({ assessmentMode: "NUMERIC", config: {} }) },
        resultRun: { findUnique: async () => ({ status: "APPROVED", sectionId: "section-1" }) },
        mark: { findUnique: async () => null, create: async () => { markWrites += 1; }, updateMany: async () => { markWrites += 1; return { count: 1 }; } },
      });
    },
  };
  const controller = new MobileController(prisma as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "TEACHER", email: "teacher@example.test" } } as SchoolRequest;
  const result = await controller.syncMarks(request, { protocolVersion: 1, operations: [{ id: "00000000-0000-4000-8000-000000000010", value: { assessmentId: "00000000-0000-4000-8000-000000000011", enrollmentId: "00000000-0000-4000-8000-000000000012", score: 15, competencyCode: null, status: "SCORED", expectedVersion: 0 } }] });
  assert.equal(result.data.results[0]?.state, "conflict");
  assert.equal(result.data.results[0]?.code, "RESULT_LOCKED");
  assert.equal(markWrites, 0);
});

test("offline mark sync replays the same operation without writing the mark twice", async () => {
  let markWrites = 0;
  let savedOperation: { actorId: string; payloadHash: string; result: unknown } | null = null;
  const savedMark = { score: 15, competencyCode: null, status: "SCORED", version: 1, updatedAt: new Date("2026-01-01T00:00:00.000Z") };
  const prisma = {
    withTenantSerializable: async <T>(_tenantId: string, callback: (tx: unknown) => Promise<T>) => callback({
      assessment: { findFirst: async () => ({ maxMark: 20, sectionId: "section-1", periodId: "period-1", offering: { classId: "class-1", teacherId: "member-1", sectionId: "section-1" } }) },
      enrollment: { findFirst: async () => ({ sectionId: "section-1", classId: "class-1", academicYearId: "year-1" }) },
      syncOperation: { findUnique: async () => savedOperation, create: async ({ data }: { data: { actorId: string; payloadHash: string; result: unknown } }) => { savedOperation = data; } },
      gradingPolicy: { findFirst: async () => ({ assessmentMode: "NUMERIC", config: {} }) },
      resultRun: { findUnique: async () => ({ status: "DRAFT", sectionId: "section-1" }) },
      mark: { findUnique: async () => null, create: async () => { markWrites += 1; }, findUniqueOrThrow: async () => savedMark },
    }),
  };
  const controller = new MobileController(prisma as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "TEACHER", email: "teacher@example.test" } } as SchoolRequest;
  const operation = { id: "00000000-0000-4000-8000-000000000020", value: { assessmentId: "00000000-0000-4000-8000-000000000021", enrollmentId: "00000000-0000-4000-8000-000000000022", score: 15, competencyCode: null, status: "SCORED", expectedVersion: 0 } };
  const first = await controller.syncMarks(request, { protocolVersion: 1, operations: [operation] });
  const replay = await controller.syncMarks(request, { protocolVersion: 1, operations: [operation] });
  assert.equal(first.data.results[0]?.state, "applied");
  assert.equal(replay.data.results[0]?.state, "applied");
  assert.deepEqual(replay.data.results[0]?.data, first.data.results[0]?.data);
  assert.equal(markWrites, 1);
});

test("institution export endpoints reject roles outside school administration before storage access", async () => {
  let databaseCalls = 0;
  let storageCalls = 0;
  const controller = new InstitutionExportController({ withTenant: async () => { databaseCalls += 1; return null; } } as never, { uploadPrivate: async () => { storageCalls += 1; return null; }, issueDownloadGrant: async () => { storageCalls += 1; return null; } } as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "TEACHER", email: "teacher@example.test" } } as SchoolRequest;
  await assert.rejects(controller.create(request), (error) => error instanceof ForbiddenException);
  await assert.rejects(controller.history(request), (error) => error instanceof ForbiddenException);
  await assert.rejects(controller.download(request, "asset-1"), (error) => error instanceof ForbiddenException);
  assert.equal(databaseCalls, 0);
  assert.equal(storageCalls, 0);
});

test("institution export download lookup remains scoped to the active tenant", async () => {
  let lookup: Record<string, unknown> | undefined;
  let grants = 0;
  const controller = new InstitutionExportController({ withTenant: async (tenantId: string, callback: (tx: unknown) => Promise<unknown>) => {
    assert.equal(tenantId, "tenant-1");
    return callback({ mediaAsset: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { lookup = where; return null; } } });
  } } as never, { issueDownloadGrant: async () => { grants += 1; return { url: "https://private.invalid" }; } } as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "SCHOOL_ADMIN", email: "admin@example.test" } } as SchoolRequest;
  await assert.rejects(controller.download(request, "asset-from-another-tenant"), (error) => error instanceof NotFoundException);
  assert.deepEqual(lookup, { tenantId: "tenant-1", id: "asset-from-another-tenant", purpose: "export" });
  assert.equal(grants, 0);
});

test("result publication rejects a run that is not yet approved", async () => {
  let updateCalls = 0;
  const prisma = {
    withTenantSerializable: async <T>(tenantId: string, callback: (tx: unknown) => Promise<T>) => {
      assert.equal(tenantId, "tenant-1");
      return callback({
        resultRun: { findFirst: async ({ where }: { where: Record<string, unknown> }) => { assert.deepEqual(where, { id: "run-1", tenantId: "tenant-1" }); return { id: "run-1", status: "DRAFT", version: 4, classId: "class-1", periodId: "period-1", sectionId: "section-1" }; }, updateMany: async () => { updateCalls += 1; return { count: 1 }; } },
        tenant: { findUnique: async () => ({ academicSetupReviewRequired: false }) },
        schoolClass: { findFirst: async () => ({ sectionId: "section-1" }) },
        academicPeriod: { findFirst: async () => ({ sectionId: "section-1" }) },
        academicSection: { findFirst: async () => ({ id: "section-1" }) },
        resultSnapshot: { findFirst: async () => ({ id: "snapshot-1" }) },
        auditEvent: { create: async () => ({ id: "event-1" }) },
      });
    },
  };
  const controller = new ResultWorkflowController(prisma as never);
  const request = { headers: {}, principal: { memberId: "member-1", tenantId: "tenant-1", sessionId: "session-1", role: "PRINCIPAL", email: "principal@example.test" } } as SchoolRequest;
  await assert.rejects(controller.publish(request, "run-1"), (error) => error instanceof ConflictException && (error.getResponse() as { code?: string }).code === "RESULT_STATE_INVALID");
  assert.equal(updateCalls, 0);
});
