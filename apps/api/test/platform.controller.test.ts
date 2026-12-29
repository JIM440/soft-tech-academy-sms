import assert from "node:assert/strict";
import test from "node:test";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { PlatformController } from "../src/platform.controller.js";
import { ObjectStorageService } from "../src/object-storage.service.js";
import { PrismaService } from "../src/prisma.service.js";
import type { PlatformRequest } from "../src/platform-auth.guard.js";

function fixture() {
  const current = { id: "content-1", type: "FEATURE", slug: "student-records", status: "PUBLISHED", position: 3, payload: { title: { en: "Current", fr: "Actuel" }, summary: { en: "Current copy", fr: "Texte actuel" }, limits: { en: "Current limits", fr: "Limites actuelles" }, capabilityIds: ["student-records"] }, version: 4, updatedById: "operator-1" };
  const revision = { id: "revision-2", websiteContentId: current.id, version: 2, status: "DRAFT", position: 1, payload: { title: { en: "Earlier", fr: "Ancien" }, summary: { en: "Earlier copy", fr: "Ancien texte" }, limits: { en: "Earlier limits", fr: "Anciennes limites" }, capabilityIds: ["student-records"] }, changedById: "operator-2", createdAt: new Date("2026-12-01T00:00:00Z") };
  const calls: { revisions: Record<string, unknown>[]; audits: Record<string, unknown>[] } = { revisions: [], audits: [] };
  const tx = {
    platformWebsiteContent: {
      findUnique: async () => ({ ...current, payload: structuredClone(current.payload) }),
      findUniqueOrThrow: async () => current,
      updateMany: async (input: { where: { version: number }; data: Record<string, unknown> }) => {
        if (input.where.version !== current.version) return { count: 0 };
        const nextVersion = current.version + 1;
        Object.assign(current, input.data, { version: nextVersion });
        return { count: 1 };
      },
    },
    platformWebsiteContentRevision: {
      findUnique: async () => revision,
      create: async (input: { data: Record<string, unknown> }) => { calls.revisions.push(input.data); return input.data; },
    },
    platformAuditEvent: { create: async (input: { data: Record<string, unknown> }) => { calls.audits.push(input.data); return input.data; } },
  };
  const prisma = { $transaction: async (callback: (value: unknown) => Promise<unknown>) => callback(tx) } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-1", role: "SUPER_ADMIN" } } as PlatformRequest;
  return { controller, request, current, revision, calls };
}

test("website content restore snapshots the live version and restores prior content as draft", async () => {
  const { controller, request, current, revision, calls } = fixture();
  const result = await controller.updateWebsiteContent(request, current.id, { expectedVersion: 4, restoreVersion: 2 });
  assert.equal(result.data.version, 5);
  assert.equal(result.data.status, "DRAFT");
  assert.deepEqual(result.data.payload, revision.payload);
  assert.equal(result.data.position, revision.position);
  assert.equal(calls.revisions.length, 1);
  assert.equal(calls.revisions[0]?.version, 4);
  assert.equal(calls.audits[0]?.action, "WEBSITE_CONTENT_RESTORED");
});

test("website content restore rejects a stale editor version before writing", async () => {
  const { controller, request, current, calls } = fixture();
  await assert.rejects(controller.updateWebsiteContent(request, current.id, { expectedVersion: 3, restoreVersion: 2 }), ConflictException);
  assert.equal(calls.revisions.length, 0);
  assert.equal(calls.audits.length, 0);
  assert.equal(current.version, 4);
});

test("support access cannot be approved by its requester", async () => {
  const grant = { id: "grant-1", tenantId: "tenant-1", status: "PENDING", requestedById: "operator-1" };
  let transactionStarted = false;
  const prisma = {
    platformSupportGrant: { findUnique: async () => grant },
    $transaction: async () => { transactionStarted = true; return null; },
  } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-1", role: "SUPER_ADMIN" } } as PlatformRequest;
  await assert.rejects(controller.decideSupport(request, grant.id, { action: "APPROVE" }), ForbiddenException);
  assert.equal(transactionStarted, false);
});

test("support access decision uses an atomic state guard and emits no audit for a stale decision", async () => {
  const grant = { id: "grant-1", tenantId: "tenant-1", status: "PENDING", requestedById: "requester-1" };
  const audits: unknown[] = [];
  let decisionWhere: unknown;
  const prisma = {
    platformSupportGrant: { findUnique: async () => grant },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
      platformSupportGrant: {
        updateMany: async (input: { where: unknown }) => { decisionWhere = input.where; return { count: 0 }; },
        findUniqueOrThrow: async () => ({ ...grant, status: "APPROVED" }),
      },
      platformAuditEvent: { create: async (input: { data: unknown }) => { audits.push(input.data); return input.data; } },
    }),
  } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-2", role: "SUPER_ADMIN" } } as PlatformRequest;
  await assert.rejects(controller.decideSupport(request, grant.id, { action: "APPROVE" }), ConflictException);
  assert.deepEqual(decisionWhere, { id: grant.id, status: "PENDING" });
  assert.equal(audits.length, 0);
});

test("price review cannot be approved by its proposer", async () => {
  const price = { id: "price-1", status: "DRAFT", createdById: "operator-1", planName: "Campus" };
  let transactionStarted = false;
  const prisma = {
    platformPriceVersion: { findUnique: async () => price },
    $transaction: async () => { transactionStarted = true; return null; },
  } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-1", role: "FINANCE_APPROVER" } } as PlatformRequest;
  await assert.rejects(controller.reviewPrice(request, price.id, { status: "APPROVED" }), ForbiddenException);
  assert.equal(transactionStarted, false);
});

test("price review status update and audit are atomic when another reviewer wins first", async () => {
  const price = { id: "price-1", status: "DRAFT", createdById: "operator-1", planName: "Campus" };
  const audits: unknown[] = [];
  let decisionWhere: unknown;
  const prisma = {
    platformPriceVersion: { findUnique: async () => price },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
      platformPriceVersion: {
        updateMany: async (input: { where: unknown }) => { decisionWhere = input.where; return { count: 0 }; },
        findUniqueOrThrow: async () => ({ ...price, status: "APPROVED" }),
      },
      platformAuditEvent: { create: async (input: { data: unknown }) => { audits.push(input.data); return input.data; } },
    }),
  } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-2", role: "FINANCE_APPROVER" } } as PlatformRequest;
  await assert.rejects(controller.reviewPrice(request, price.id, { status: "APPROVED" }), ConflictException);
  assert.deepEqual(decisionWhere, { id: price.id, status: "DRAFT" });
  assert.equal(audits.length, 0);
});

test("payment review rejects self-approval before changing payment state", async () => {
  let transactionStarted = false;
  const prisma = { platformPaymentApproval: { findUnique: async () => ({ status: "PENDING", createdById: "operator-1", subscriptionId: "subscription-1" }) }, $transaction: async () => { transactionStarted = true; } } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-1", role: "FINANCE_APPROVER" } } as PlatformRequest;
  await assert.rejects(controller.reviewPayment(request, "payment-1", { status: "APPROVED", reviewNote: "Verified evidence" }), ForbiddenException);
  assert.equal(transactionStarted, false);
});

test("payment review stale decision writes no audit event", async () => {
  const audits: unknown[] = [];
  const prisma = {
    platformPaymentApproval: { findUnique: async () => ({ status: "PENDING", createdById: "operator-1", subscriptionId: "subscription-1" }) },
    $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
      platformPaymentApproval: { updateMany: async () => ({ count: 0 }) },
      platformAuditEvent: { create: async ({ data }: { data: unknown }) => { audits.push(data); return data; } },
    }),
  } as unknown as PrismaService;
  const controller = new PlatformController(prisma, {} as ObjectStorageService);
  const request = { principal: { id: "operator-2", role: "FINANCE_APPROVER" } } as PlatformRequest;
  await assert.rejects(controller.reviewPayment(request, "payment-1", { status: "APPROVED", reviewNote: "Verified evidence" }), ConflictException);
  assert.equal(audits.length, 0);
});

const forbiddenRoleCases: { name: string; role: "COMMERCIAL_SUPPORT" | "FINANCE_APPROVER"; call: (controller: PlatformController, request: PlatformRequest) => Promise<unknown> }[] = [
  { name: "commercial support cannot review a price", role: "COMMERCIAL_SUPPORT", call: (controller, request) => controller.reviewPrice(request, "price-1", { status: "APPROVED" }) },
  { name: "commercial support cannot review a refund", role: "COMMERCIAL_SUPPORT", call: (controller, request) => controller.reviewRefund(request, "refund-1", { status: "APPROVED", reviewNote: "Reviewed carefully" }) },
  { name: "commercial support cannot review payment evidence", role: "COMMERCIAL_SUPPORT", call: (controller, request) => controller.reviewPayment(request, "payment-1", { status: "APPROVED", reviewNote: "Reviewed carefully" }) },
  { name: "finance approvers cannot propose prices", role: "FINANCE_APPROVER", call: (controller, request) => controller.proposePrice(request, {}) },
  { name: "finance approvers cannot submit commercial payment evidence", role: "FINANCE_APPROVER", call: (controller, request) => controller.recordPayment(request, {}) },
  { name: "commercial support cannot create institutions", role: "COMMERCIAL_SUPPORT", call: (controller, request) => controller.createInstitution(request, {}) },
];

for (const scenario of forbiddenRoleCases) {
  test(`platform role boundary: ${scenario.name}`, async () => {
    const prisma = new Proxy({}, { get() { throw new Error("Unauthorized role reached Prisma."); } }) as PrismaService;
    const controller = new PlatformController(prisma, {} as ObjectStorageService);
    const request = { principal: { id: "operator-3", role: scenario.role } } as PlatformRequest;
    await assert.rejects(scenario.call(controller, request), ForbiddenException);
  });
}

const auditedApprovalCases: { name: string; model: "platformRefundApproval" | "platformPartnershipAgreement" | "platformExpense" | "platformFinanceSnapshot" | "platformDistribution"; call: (controller: PlatformController, request: PlatformRequest) => Promise<unknown> }[] = [
  { name: "refund", model: "platformRefundApproval", call: (controller, request) => controller.reviewRefund(request, "approval-1", { status: "APPROVED", reviewNote: "Reviewed carefully" }) },
  { name: "partnership agreement", model: "platformPartnershipAgreement", call: (controller, request) => controller.reviewPartnershipAgreement(request, "approval-1", { status: "APPROVED" }) },
  { name: "platform expense", model: "platformExpense", call: (controller, request) => controller.reviewPlatformExpense(request, "approval-1", { status: "APPROVED", reviewNote: "Reviewed carefully" }) },
  { name: "finance snapshot", model: "platformFinanceSnapshot", call: (controller, request) => controller.reviewFinanceSnapshot(request, "approval-1", { status: "APPROVED" }) },
  { name: "partner distribution", model: "platformDistribution", call: (controller, request) => controller.reviewPartnerDistribution(request, "approval-1", { status: "APPROVED", reviewNote: "Verified externally" }) },
];

for (const scenario of auditedApprovalCases) {
  test(`${scenario.name} approval is rejected as stale without an audit event`, async () => {
    const audits: unknown[] = [];
    const tx = Object.fromEntries(auditedApprovalCases.map(({ model }) => [model, {
      findUnique: async () => ({ status: model === "platformPartnershipAgreement" ? "DRAFT" : "PENDING", createdById: "requester-1", amount: 100, reference: "REF-1", reviewNote: "Review" }),
      updateMany: async () => ({ count: 0 }),
      findUniqueOrThrow: async () => { throw new Error("Stale approval must not load a reviewed row."); },
    }]));
    const prisma = { $transaction: async (callback: (value: unknown) => Promise<unknown>) => callback({ ...tx, platformAuditEvent: { create: async ({ data }: { data: unknown }) => { audits.push(data); return data; } } }) } as unknown as PrismaService;
    const controller = new PlatformController(prisma, {} as ObjectStorageService);
    const request = { principal: { id: "reviewer-1", role: "FINANCE_APPROVER" } } as PlatformRequest;
    await assert.rejects(scenario.call(controller, request), ConflictException);
    assert.equal(audits.length, 0);
  });

  test(`${scenario.name} approval rejects self-review before writing`, async () => {
    let writes = 0;
    const tx = Object.fromEntries(auditedApprovalCases.map(({ model }) => [model, {
      findUnique: async () => ({ status: model === "platformPartnershipAgreement" ? "DRAFT" : "PENDING", createdById: "reviewer-1" }),
      updateMany: async () => { writes += 1; return { count: 1 }; },
    }]));
    const prisma = { $transaction: async (callback: (value: unknown) => Promise<unknown>) => callback(tx) } as unknown as PrismaService;
    const controller = new PlatformController(prisma, {} as ObjectStorageService);
    const request = { principal: { id: "reviewer-1", role: "FINANCE_APPROVER" } } as PlatformRequest;
    await assert.rejects(scenario.call(controller, request), ForbiddenException);
    assert.equal(writes, 0);
  });
}
