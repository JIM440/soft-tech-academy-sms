import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformOnboardingService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list() {
    return { data: await this.prisma.tenant.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, code: true, name: true, status: true, platformOnboardingTrack: true }, take: 500 }) };
  }
  async update(actorId: string, tenantId: string, input: { migrationStatus?: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED" | undefined; migrationTargetAt?: string | null | undefined; trainingStatus?: "NOT_SCHEDULED" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED" | undefined; trainingTargetAt?: string | null | undefined; notes?: string | null | undefined }) {
    if (!await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const current = await this.prisma.platformOnboardingTrack.findUnique({ where: { tenantId } });
    const migrationStatus = input.migrationStatus ?? current?.migrationStatus ?? "NOT_STARTED"; const trainingStatus = input.trainingStatus ?? current?.trainingStatus ?? "NOT_SCHEDULED";
    const data = await this.prisma.platformOnboardingTrack.upsert({ where: { tenantId }, create: { tenantId, updatedById: actorId, migrationStatus, trainingStatus, ...(input.migrationTargetAt !== undefined ? { migrationTargetAt: input.migrationTargetAt ? new Date(input.migrationTargetAt) : null } : {}), ...(input.trainingTargetAt !== undefined ? { trainingTargetAt: input.trainingTargetAt ? new Date(input.trainingTargetAt) : null } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}), ...(migrationStatus === "COMPLETED" ? { migrationCompletedAt: new Date() } : {}), ...(trainingStatus === "COMPLETED" ? { trainingCompletedAt: new Date() } : {}) }, update: { updatedById: actorId, migrationStatus, trainingStatus, ...(input.migrationTargetAt !== undefined ? { migrationTargetAt: input.migrationTargetAt ? new Date(input.migrationTargetAt) : null } : {}), ...(input.trainingTargetAt !== undefined ? { trainingTargetAt: input.trainingTargetAt ? new Date(input.trainingTargetAt) : null } : {}), ...(input.notes !== undefined ? { notes: input.notes } : {}), ...(input.migrationStatus !== undefined ? { migrationCompletedAt: migrationStatus === "COMPLETED" ? current?.migrationCompletedAt ?? new Date() : null } : {}), ...(input.trainingStatus !== undefined ? { trainingCompletedAt: trainingStatus === "COMPLETED" ? current?.trainingCompletedAt ?? new Date() : null } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_ONBOARDING_TRACK_UPDATED", targetType: "PlatformOnboardingTrack", targetId: data.id, metadata: { tenantId, migrationStatus, trainingStatus } } });
    return { data };
  }
}
