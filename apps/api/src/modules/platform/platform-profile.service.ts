import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformProfileService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  update(actor: { id: string; fullName: string }, input: { fullName: string; avatarUrl: string }) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformIdentity.update({ where: { id: actor.id }, data: { fullName: input.fullName, avatarUrl: input.avatarUrl || null }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, avatarUrl: true, createdAt: true } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_PROFILE_UPDATED", targetType: "PlatformIdentity", targetId: actor.id, metadata: { fullNameChanged: updated.fullName !== actor.fullName, avatarChanged: true } } });
      return { data: updated };
    });
  }
}
