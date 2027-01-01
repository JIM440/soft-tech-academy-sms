import { ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import type { Prisma } from "../generated/prisma-v2/client.js";
import { V2PrismaService } from "./v2-prisma.service.js";

const staffRoles = ["TEACHER", "EXAM_OFFICER", "BURSAR"] as const;
type StaffRole = typeof staffRoles[number];

@Injectable()
export class V2SchoolUsersService {
  constructor(private readonly prisma: V2PrismaService) {}

  async listStaff(schoolId: string, input: { page: number; pageSize: number; query?: string }) {
    return this.prisma.withSchool(schoolId, async (tx) => {
      const where: Prisma.SchoolUserWhereInput = {
        schoolId,
        role: { in: [...staffRoles] },
        ...(input.query ? { OR: [
          { fullName: { contains: input.query, mode: "insensitive" } },
          { email: { contains: input.query, mode: "insensitive" } },
        ] } : {}),
      };
      const [items, total] = await Promise.all([
        tx.schoolUser.findMany({
          where,
          select: { id: true, fullName: true, email: true, role: true, status: true },
          orderBy: [{ status: "asc" }, { fullName: "asc" }],
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
        }),
        tx.schoolUser.count({ where }),
      ]);
      return { data: items, pagination: { page: input.page, pageSize: input.pageSize, total, totalPages: Math.ceil(total / input.pageSize) } };
    });
  }

  async inviteStaff(input: { schoolId: string; actorId: string; requestId: string; fullName: string; email: string; role: StaffRole }) {
    const email = input.email.trim().toLocaleLowerCase("en-US");
    const temporaryPassword = randomBytes(15).toString("base64url");
    const passwordHash = await argon2.hash(temporaryPassword);
    try {
      const data = await this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
        const user = await tx.schoolUser.create({
          data: {
            schoolId: input.schoolId,
            email,
            normalizedEmail: email,
            fullName: input.fullName.trim(),
            role: input.role,
            passwordHash,
            mustResetPassword: true,
          },
          select: { id: true, fullName: true, email: true, role: true, status: true },
        });
        await tx.auditEvent.create({
          data: {
            schoolId: input.schoolId,
            actorId: input.actorId,
            action: "STAFF_ACCOUNT_CREATED",
            targetType: "SchoolUser",
            targetId: user.id,
            requestId: input.requestId,
            metadata: { role: user.role },
          },
        });
        return user;
      });
      return { data, temporaryPassword };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "STAFF_EMAIL_ALREADY_USED" });
      throw error;
    }
  }

  async setStaffStatus(input: { schoolId: string; actorId: string; requestId: string; schoolUserId: string; status: "ACTIVE" | "INACTIVE" }) {
    return this.prisma.withSchoolSerializable(input.schoolId, async (tx) => {
      const changed = await tx.schoolUser.updateMany({
        where: { id: input.schoolUserId, schoolId: input.schoolId, role: { in: [...staffRoles] } },
        data: { status: input.status, version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ForbiddenException({ code: "STAFF_NOT_AVAILABLE" });
      const user = await tx.schoolUser.findUniqueOrThrow({
        where: { id: input.schoolUserId },
        select: { id: true, fullName: true, email: true, role: true, status: true },
      });
      if (user.status === "INACTIVE") {
        await tx.schoolSession.updateMany({ where: { schoolId: input.schoolId, schoolUserId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await tx.auditEvent.create({
        data: {
          schoolId: input.schoolId,
          actorId: input.actorId,
          action: user.status === "ACTIVE" ? "STAFF_ACCOUNT_ACTIVATED" : "STAFF_ACCOUNT_DEACTIVATED",
          targetType: "SchoolUser",
          targetId: user.id,
          requestId: input.requestId,
        },
      });
      return { data: user };
    });
  }
}
