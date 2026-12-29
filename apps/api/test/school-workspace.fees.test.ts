import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { SchoolWorkspaceController } from "../src/school-workspace.controller.js";
import { ObjectStorageService } from "../src/object-storage.service.js";
import { PrismaService } from "../src/prisma.service.js";
import type { SchoolRequest } from "../src/auth.guard.js";

function fixture() {
  const writes: { payment?: Record<string, unknown>; audit?: Record<string, unknown> } = {};
  const tx = {
    feeAccount: { findFirst: async () => ({ id: "account-1", amountDue: 1000, payments: [{ amount: 200 }] }) },
    feePayment: { create: async ({ data, select }: { data: Record<string, unknown>; select: Record<string, boolean> }) => {
      writes.payment = data;
      return Object.fromEntries(Object.keys(select).map((key) => [key, key === "id" ? "payment-12345678" : key === "amount" ? data.amount : data[key] ?? "POSTED"]));
    } },
    auditEvent: { create: async ({ data }: { data: Record<string, unknown> }) => { writes.audit = data; return data; } },
  };
  const prisma = { withTenantSerializable: async (_tenantId: string, callback: (client: unknown) => Promise<unknown>) => callback(tx) } as unknown as PrismaService;
  const controller = new SchoolWorkspaceController(prisma, {} as ObjectStorageService);
  const request = { principal: { tenantId: "tenant-1", memberId: "bursar-1", role: "BURSAR" }, headers: {} } as SchoolRequest;
  return { controller, request, writes };
}

test("school fee payment records who paid and who recorded it", async () => {
  const { controller, request, writes } = fixture();
  const result = await controller.recordPayment(request, "account-1", { amount: 300, payerName: "Aline Njoya", method: "CASH" });
  assert.equal(writes.payment?.payerName, "Aline Njoya");
  assert.equal(writes.payment?.recordedBy, "bursar-1");
  assert.deepEqual(writes.audit?.metadata, { accountId: "account-1", amount: 300, payerName: "Aline Njoya", method: "CASH" });
  assert.equal(result.data.amount, 300);
});

test("school fee payment requires a payer name", async () => {
  const { controller, request, writes } = fixture();
  await assert.rejects(controller.recordPayment(request, "account-1", { amount: 300, method: "CASH" }), BadRequestException);
  assert.equal(writes.payment, undefined);
  assert.equal(writes.audit, undefined);
});
