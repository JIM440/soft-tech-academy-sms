import { BadRequestException, Body, Controller, Inject, Post, ServiceUnavailableException } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import * as argon2 from "argon2";
import { z } from "zod";
import { PrismaService } from "../../prisma.service.js";

const requestSchema = z.object({ tenantSlug: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254) });
const codeSchema = requestSchema.extend({ code: z.string().regex(/^\d{6}$/) });
const finishSchema = codeSchema.extend({ newPassword: z.string().min(12).max(200) });
const genericMessage = "If an active teacher account matches those details, a verification code has been sent.";

@Controller("v1/auth/school/password-reset")
export class TeacherPasswordResetController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post("request")
  @Throttle({ default: { limit: 3, ttl: 300_000 } })
  async request(@Body() body: unknown) {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST" });
    const email = parsed.data.email.toLowerCase();
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: parsed.data.tenantSlug }, select: { id: true, status: true, name: true } });
    const member = tenant?.status === "ACTIVE" ? await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail: email } }, select: { id: true, email: true, role: true, status: true } })) : null;
    if (tenant && member?.role === "TEACHER" && member.status === "ACTIVE") {
      const apiKey = process.env.RESEND_API_KEY;
      const from = process.env.EMAIL_FROM;
      if (!apiKey || !from) throw new ServiceUnavailableException({ code: "EMAIL_DELIVERY_UNAVAILABLE", message: "Password reset email delivery is not configured." });
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const codeHash = createHash("sha256").update(`${tenant.id}:${member.id}:${code}`).digest("hex");
      await this.prisma.withTenant(tenant.id, async (tx) => {
        await tx.teacherPasswordResetOtp.updateMany({ where: { tenantId: tenant.id, memberId: member.id, usedAt: null }, data: { usedAt: new Date() } });
        await tx.teacherPasswordResetOtp.create({ data: { tenantId: tenant.id, memberId: member.id, codeHash, expiresAt: new Date(Date.now() + 10 * 60_000) } });
      });
      const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" }, body: JSON.stringify({ from, to: [member.email], subject: `${tenant.name} account verification code`, text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.` }) }).catch(() => null);
      if (!response?.ok) throw new ServiceUnavailableException({ code: "EMAIL_DELIVERY_FAILED", message: "The verification email could not be sent. Try again later." });
    }
    return { message: genericMessage };
  }

  @Post("verify-code")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  async verifyCode(@Body() body: unknown) {
    const parsed = codeSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST" });
    const email = parsed.data.email.toLowerCase();
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: parsed.data.tenantSlug }, select: { id: true, status: true } });
    const member = tenant?.status === "ACTIVE" ? await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail: email } }, select: { id: true, role: true, status: true } })) : null;
    if (!tenant || !member || member.role !== "TEACHER" || member.status !== "ACTIVE") throw new BadRequestException({ code: "RESET_CODE_INVALID", message: "The code is invalid or expired." });
    const codeHash = createHash("sha256").update(`${tenant.id}:${member.id}:${parsed.data.code}`).digest("hex");
    const valid = await this.prisma.withTenant(tenant.id, async (tx) => {
      const challenge = await tx.teacherPasswordResetOtp.findFirst({ where: { tenantId: tenant.id, memberId: member.id, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } }, orderBy: { createdAt: "desc" } });
      if (!challenge) return false;
      const supplied = Buffer.from(codeHash, "hex");
      const stored = Buffer.from(challenge.codeHash, "hex");
      if (supplied.length === stored.length && timingSafeEqual(supplied, stored)) return true;
      await tx.teacherPasswordResetOtp.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      return false;
    });
    if (!valid) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: "The code is invalid or expired." });
    return { message: "Verification code accepted." };
  }

  @Post("verify")
  @Throttle({ default: { limit: 5, ttl: 300_000 } })
  async verify(@Body() body: unknown) {
    const parsed = finishSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST" });
    const email = parsed.data.email.toLowerCase();
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: parsed.data.tenantSlug }, select: { id: true, status: true } });
    const member = tenant?.status === "ACTIVE" ? await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail: email } }, select: { id: true, role: true, status: true } })) : null;
    if (!tenant || !member || member.role !== "TEACHER" || member.status !== "ACTIVE") throw new BadRequestException({ code: "RESET_CODE_INVALID", message: "The code is invalid or expired." });
    const codeHash = createHash("sha256").update(`${tenant.id}:${member.id}:${parsed.data.code}`).digest("hex");
    const replacementHash = await argon2.hash(parsed.data.newPassword, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    const changed = await this.prisma.withTenant(tenant.id, async (tx) => {
      const challenge = await tx.teacherPasswordResetOtp.findFirst({ where: { tenantId: tenant.id, memberId: member.id, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } }, orderBy: { createdAt: "desc" } });
      if (!challenge) return false;
      const supplied = Buffer.from(codeHash, "hex");
      const stored = Buffer.from(challenge.codeHash, "hex");
      if (supplied.length !== stored.length || !timingSafeEqual(supplied, stored)) {
        await tx.teacherPasswordResetOtp.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
        return false;
      }
      const consumed = await tx.teacherPasswordResetOtp.updateMany({ where: { id: challenge.id, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } }, data: { usedAt: new Date() } });
      if (!consumed.count) return false;
      await tx.tenantMember.update({ where: { id: member.id }, data: { passwordHash: replacementHash, mustResetPassword: false, version: { increment: 1 } } });
      await tx.authSession.updateMany({ where: { tenantId: tenant.id, memberId: member.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return true;
    });
    if (!changed) throw new BadRequestException({ code: "RESET_CODE_INVALID", message: "The code is invalid or expired." });
    return { message: "Password reset complete. Sign in with your new password." };
  }
}
