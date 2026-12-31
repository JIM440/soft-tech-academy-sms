import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma.service.js";
import type { PlatformPrincipal } from "../auth/platform-auth.guard.js";

const checkSchema = z.object({ databaseIntegrity: z.boolean(), migrations: z.boolean(), tenantIsolation: z.boolean(), authentication: z.boolean(), studentRecords: z.boolean(), resultSnapshots: z.boolean(), privateFiles: z.boolean(), pointInTimeConsistency: z.boolean() });
const drillSchema = z.object({ backupReference: z.string().trim().min(4).max(180).regex(/^[a-zA-Z0-9._:-]+$/, "Use a non-secret backup identifier."), backupCapturedAt: z.string().datetime({ offset: true }), restoreStartedAt: z.string().datetime({ offset: true }), restoreCompletedAt: z.string().datetime({ offset: true }), rpoMinutes: z.number().int().min(0).max(10080), checks: checkSchema, findings: z.string().trim().max(2000).optional(), followUp: z.string().trim().max(2000).optional() });

@Injectable()
export class RecoveryDrillsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list() {
    return { data: await this.prisma.platformRecoveryDrill.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { recordedBy: { select: { id: true, fullName: true, email: true } } } }) };
  }
  async record(actor: PlatformPrincipal, body: unknown) {
    const parsed = drillSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_RECOVERY_DRILL", issues: parsed.error.issues });
    const backupCapturedAt = new Date(parsed.data.backupCapturedAt); const restoreStartedAt = new Date(parsed.data.restoreStartedAt); const restoreCompletedAt = new Date(parsed.data.restoreCompletedAt);
    if (backupCapturedAt > restoreStartedAt || restoreStartedAt >= restoreCompletedAt || restoreCompletedAt > new Date()) throw new BadRequestException({ code: "RECOVERY_DRILL_TIME_ORDER", message: "Record a completed restore: backup capture, restore start, then restore completion." });
    const checks = parsed.data.checks; const rtoSeconds = Math.ceil((restoreCompletedAt.getTime() - restoreStartedAt.getTime()) / 1000);
    const passed = Object.values(checks).every(Boolean) && parsed.data.rpoMinutes <= 24 * 60 && rtoSeconds <= 8 * 60 * 60;
    if (!passed && !parsed.data.findings?.trim()) throw new BadRequestException({ code: "RECOVERY_DRILL_FINDINGS_REQUIRED", message: "Describe failed checks in findings." });
    const data = await this.prisma.$transaction(async (tx) => {
      const drill = await tx.platformRecoveryDrill.create({ data: { environment: "ISOLATED_STAGING", backupReference: parsed.data.backupReference, backupCapturedAt, restoreStartedAt, restoreCompletedAt, rpoMinutes: parsed.data.rpoMinutes, rtoSeconds, status: passed ? "PASSED" : "FAILED", checks, findings: parsed.data.findings?.trim() || null, followUp: parsed.data.followUp?.trim() || null, recordedById: actor.id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `RECOVERY_DRILL_${drill.status}`, targetType: "PlatformRecoveryDrill", targetId: drill.id, metadata: { environment: drill.environment, backupReference: drill.backupReference, rpoMinutes: drill.rpoMinutes, rtoSeconds, checks } } });
      return drill;
    });
    return { data };
  }
}
