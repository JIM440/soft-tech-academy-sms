import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformOperatorsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(page: number, pageSize: number) {
    const [identities, total] = await Promise.all([
      this.prisma.platformIdentity.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, avatarUrl: true, createdAt: true } }),
      this.prisma.platformIdentity.count(),
    ]);
    return { data: identities, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
  async create(actorId: string, input: { email: string; fullName: string; password: string; role: "SUPER_ADMIN" | "COMMERCIAL_SUPPORT" | "FINANCE_APPROVER" }) {
    const email = input.email.trim().toLowerCase();
    if (await this.prisma.platformIdentity.findUnique({ where: { email }, select: { id: true } })) throw new ConflictException({ code: "OPERATOR_EXISTS" });
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    try {
      const identity = await this.prisma.$transaction(async (tx) => {
        const created = await tx.platformIdentity.create({ data: { email, fullName: input.fullName, role: input.role, passwordHash, mfaRequired: false }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } });
        await tx.platformAuditEvent.create({ data: { actorId, action: "PLATFORM_OPERATOR_CREATED", targetType: "PlatformIdentity", targetId: created.id, metadata: { email, role: created.role } } });
        return created;
      });
      return { data: identity };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "OPERATOR_EXISTS" });
      throw error;
    }
  }
  async setActive(actorId: string, id: string, active: boolean) {
    const target = await this.prisma.platformIdentity.findUnique({ where: { id }, select: { id: true, email: true, role: true } });
    if (!target) throw new BadRequestException({ code: "OPERATOR_NOT_FOUND" });
    if (!active && target.role === "SUPER_ADMIN") {
      const activeAdmins = await this.prisma.platformIdentity.count({ where: { role: "SUPER_ADMIN", active: true } });
      if (activeAdmins <= 1) throw new ConflictException({ code: "LAST_SUPER_ADMIN", message: "Keep at least one active super administrator." });
    }
    const changed = await this.prisma.$transaction(async (tx) => {
      const identity = await tx.platformIdentity.update({ where: { id }, data: { active }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } });
      if (!active) await tx.platformAuthSession.updateMany({ where: { identityId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.platformAuditEvent.create({ data: { actorId, action: "PLATFORM_OPERATOR_ACCESS_CHANGED", targetType: "PlatformIdentity", targetId: id, metadata: { role: target.role, active: identity.active } } });
      return identity;
    });
    return { data: changed };
  }
}
