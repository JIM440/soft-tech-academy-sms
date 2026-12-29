import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ReportsController } from "../src/reports.controller.js";
import { ObjectStorageService } from "../src/object-storage.service.js";
import { PrismaService } from "../src/prisma.service.js";
import type { SchoolRequest } from "../src/auth.guard.js";

const runId = "65000000-0000-4000-8000-000000000001";
const templateId = "65000000-0000-4000-8000-000000000002";

function fixture(options: { role?: string; runSection?: string; snapshotSection?: string; templateSection?: string; status?: "APPROVED" | "PUBLISHED"; version?: number; snapshotVersion?: number } = {}) {
  const runSection = options.runSection ?? "section-1";
  const snapshotSection = options.snapshotSection ?? runSection;
  const templateSection = options.templateSection ?? runSection;
  const run = {
    id: runId,
    sectionId: runSection,
    status: options.status ?? "APPROVED",
    version: options.version ?? 4,
    snapshots: [{ version: options.snapshotVersion ?? 4, sectionId: snapshotSection, payload: { learners: [{ studentId: "student-1", matricule: "DA-001", fullName: "Aline Njoya", summary: { overallPercent: 82, overallGrade: "A", promotionEligible: true }, marks: [] }] } }],
  };
  const template = { id: templateId, sectionId: templateSection, kind: "REPORT_CARD", language: "en", name: "Term report", config: { title: "Term report", showComments: true, showMarks: true } };
  const queries: { run?: unknown; template?: unknown } = {};
  const prisma = { withTenant: async (_tenantId: string, callback: (tx: unknown) => Promise<unknown>) => callback({
    resultRun: { findFirst: async (query: unknown) => { queries.run = query; return run; } },
    reportTemplate: { findFirst: async (query: unknown) => { queries.template = query; return template; } },
  }) } as unknown as PrismaService;
  const controller = new ReportsController(prisma, {} as ObjectStorageService);
  const request = { principal: { tenantId: "tenant-1", memberId: "admin-1", role: options.role ?? "SCHOOL_ADMIN" } } as SchoolRequest;
  return { controller, request, run, template, queries };
}

test("report preview is built from the latest approved snapshot and matching section template", async () => {
  const { controller, request, queries } = fixture();
  const result = await controller.preview(request, { resultRunId: runId, templateId });
  assert.equal(result.data.snapshotVersion, 4);
  assert.equal(result.data.learnerCount, 1);
  assert.equal(result.data.learners[0]?.summary?.overallGrade, "A");
  assert.deepEqual((queries.run as { where: unknown }).where, { id: runId, tenantId: "tenant-1", status: { in: ["APPROVED", "PUBLISHED"] } });
  assert.deepEqual((queries.template as { where: unknown }).where, { id: templateId, tenantId: "tenant-1", active: true });
});

test("report preview rejects a template from another section", async () => {
  const { controller, request } = fixture({ templateSection: "section-2" });
  await assert.rejects(controller.preview(request, { resultRunId: runId, templateId }), NotFoundException);
});

test("report preview rejects an approved snapshot that is stale for the published run", async () => {
  const { controller, request } = fixture({ status: "PUBLISHED", version: 4, snapshotVersion: 2 });
  await assert.rejects(controller.preview(request, { resultRunId: runId, templateId }), BadRequestException);
});

test("report preview is unavailable to school roles outside report management", async () => {
  const { controller, request } = fixture({ role: "TEACHER" });
  await assert.rejects(controller.preview(request, { resultRunId: runId, templateId }), ForbiddenException);
});
