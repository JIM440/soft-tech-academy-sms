import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import * as argon2 from "argon2";
import { V2PrismaService } from "./v2-prisma.service.js";

const genericMessage = "If an active teacher account matches those details, a verification code has been sent.";
const invalidMessage = "The code is invalid or expired.";

@Injectable()
export class V2PasswordResetService {
  constructor(private readonly prisma: V2PrismaService) {}

  async request(input: { schoolSlug: string; email: string }) {
    const email = input.email.trim().toLocaleLowerCase("en-US");
    const school = await this.prisma.school.findUnique({ where: { slug: input.schoolSlug }, select: { id: true, status: true, name: true } });
    const user = school?.status === "ACTIVE"
      ? await this.prisma.withSchool(school.id, (tx) => tx.schoolUser.findUnique({
        where: { schoolId_normalizedEmail: { schoolId: school.id, normalizedEmail: email } },
        select: { id: true, email: true, role: true, status: true },
      }))
      : null;

    if (school?.status === "ACTIVE" && user?.role === "TEACHER" && user.status === "ACTIVE") {
      const apiKey = process.env.RESEND_API_KEY;
      const from = process.env.EMAIL_FROM;
      if (!apiKey || !from) throw new ServiceUnavailableException({ code: "EMAIL_DELIVERY_UNAVAILABLE", message: "Password reset email delivery is not configured." });
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const codeHash = createHash("sha256").update(`${school.id}:${user.id}:${code}`).digest("hex");
      await this.prisma.withSchoolSerializable(school.id, async (tx) => {
        await tx.passwordReset.updateMany({ where: { schoolId: school.id, schoolUserId: user.id, consumedAt: null }, data: { consumedAt: new Date() } });
        await tx.passwordReset.create({ data: { schoolId: school.id, schoolUserId: user.id, codeHash, expiresAt: new Date(Date.now() + 10 * 60_000) } });
      });
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          from,
          to: [user.email],
          subject: `${school.name} account verification code`,
          text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
        }),
      }).catch(() => null);
      if (!response?.ok) throw new ServiceUnavailableException({ code: "EMAIL_DELIVERY_FAILED", message: "The verification email could not be sent. Try again later." });
    }
    return { message: genericMessage };
  }

  async verifyCode(input: { schoolSlug: string; email: string; code: string }) {
    const user = await this.findActiveTeacher(input.schoolSlug, input.email);
    if (!user) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: invalidMessage });
    const codeHash = createHash("sha256").update(`${user.schoolId}:${user.id}:${input.code}`).digest("hex");
    const valid = await this.prisma.withSchoolSerializable(user.schoolId, async (tx) => {
      const challenge = await tx.passwordReset.findFirst({
        where: { schoolId: user.schoolId, schoolUserId: user.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
        orderBy: { createdAt: "desc" },
      });
      if (!challenge) return false;
      if (this.constantTimeHashMatches(challenge.codeHash, codeHash)) return true;
      await tx.passwordReset.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      return false;
    });
    if (!valid) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: invalidMessage });
    return { message: "Verification code accepted." };
  }

  async complete(input: { schoolSlug: string; email: string; code: string; newPassword: string }) {
    const user = await this.findActiveTeacher(input.schoolSlug, input.email);
    if (!user) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: invalidMessage });
    const codeHash = createHash("sha256").update(`${user.schoolId}:${user.id}:${input.code}`).digest("hex");
    const replacementHash = await argon2.hash(input.newPassword, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    const changed = await this.prisma.withSchoolSerializable(user.schoolId, async (tx) => {
      const challenge = await tx.passwordReset.findFirst({
        where: { schoolId: user.schoolId, schoolUserId: user.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
        orderBy: { createdAt: "desc" },
      });
      if (!challenge) return false;
      if (!this.constantTimeHashMatches(challenge.codeHash, codeHash)) {
        await tx.passwordReset.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
        return false;
      }
      const consumed = await tx.passwordReset.updateMany({
        where: { id: challenge.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
        data: { consumedAt: new Date() },
      });
      if (!consumed.count) return false;
      await tx.schoolUser.update({ where: { id: user.id }, data: { passwordHash: replacementHash, mustResetPassword: false, version: { increment: 1 } } });
      await tx.schoolSession.updateMany({ where: { schoolId: user.schoolId, schoolUserId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return true;
    });
    if (!changed) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: invalidMessage });
    return { message: "Password reset complete. Sign in with your new password." };
  }

  private async findActiveTeacher(schoolSlug: string, emailInput: string) {
    const school = await this.prisma.school.findUnique({ where: { slug: schoolSlug }, select: { id: true, status: true } });
    if (!school || school.status !== "ACTIVE") return null;
    const email = emailInput.trim().toLocaleLowerCase("en-US");
    const user = await this.prisma.withSchool(school.id, (tx) => tx.schoolUser.findUnique({
      where: { schoolId_normalizedEmail: { schoolId: school.id, normalizedEmail: email } },
      select: { id: true, schoolId: true, role: true, status: true },
    }));
    return user?.role === "TEACHER" && user.status === "ACTIVE" ? user : null;
  }

  private constantTimeHashMatches(storedHash: string, suppliedHash: string) {
    const stored = Buffer.from(storedHash, "hex");
    const supplied = Buffer.from(suppliedHash, "hex");
    return stored.length === supplied.length && timingSafeEqual(stored, supplied);
  }
}
