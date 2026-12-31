import { ConflictException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../../prisma.service.js";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function encodeBase32(bytes: Buffer) {
  let bits = 0; let value = 0; let output = "";
  for (const byte of bytes) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { output += base32Alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) output += base32Alphabet[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(secret: string) {
  let bits = 0; let value = 0; const bytes: number[] = [];
  for (const char of secret.toUpperCase().replace(/=+$/g, "")) { const digit = base32Alphabet.indexOf(char); if (digit < 0) throw new Error("Invalid MFA secret"); value = (value << 5) | digit; bits += 5; if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(bytes);
}

function currentTotp(secret: string, now = Date.now()) {
  const counter = Math.floor(now / 30_000); const message = Buffer.alloc(8); message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1]! & 15; const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

function validTotp(secret: string, code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const now = Date.now();
  return [-30_000, 0, 30_000].some((offset) => currentTotp(secret, now + offset) === code);
}

function recoveryCodeHash(code: string) {
  return createHash("sha256").update(code.replaceAll("-", "").toUpperCase()).digest("hex");
}

function encryptionKey() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_ACCESS_SECRET must be configured before platform MFA is used.");
  return createHash("sha256").update(`softtech-platform-mfa:${secret}`).digest();
}

function encryptSecret(value: string) {
  const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

function decryptSecret(value: string) {
  const [version, ivText, tagText, cipherText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !cipherText) throw new Error("Unsupported encrypted MFA secret");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(cipherText, "base64url")), decipher.final()]).toString("utf8");
}

@Injectable()
export class PlatformAuthService {
  private dummyHash: Promise<string>;
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(JwtService) private readonly jwt: JwtService) { this.dummyHash = argon2.hash(randomBytes(32)); }

  private async verifiedIdentity(emailInput: string, password: string) {
    const email = emailInput.trim().toLocaleLowerCase("en-US");
    const identity = await this.prisma.platformIdentity.findUnique({ where: { email } });
    const hash = identity?.passwordHash ?? await this.dummyHash;
    const valid = await argon2.verify(hash, password).catch(() => false);
    if (!valid || !identity || !identity.active) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS", message: "Platform sign-in details could not be verified." });
    return identity;
  }

  async setupMfa(input: { email: string; password: string; secret?: string | undefined; code?: string | undefined }) {
    const identity = await this.verifiedIdentity(input.email, input.password);
    if (identity.mfaSecretEncrypted) throw new ConflictException({ code: "MFA_ALREADY_ENROLLED", message: "An authenticator is already enrolled for this account." });
    if (input.secret) {
      if (!/^[A-Z2-7]{32}$/i.test(input.secret) || !input.code || !validTotp(input.secret, input.code)) {
        throw new UnauthorizedException({ code: "MFA_INVALID", message: "Enter the current six-digit code from the authenticator app to finish setup." });
      }
      const recoveryCodes = Array.from({ length: 10 }, () => {
        const value = String(randomBytes(5).readUIntBE(0, 5) % 1_000_000_000_000).padStart(12, "0");
        return `${value.slice(0, 6)}-${value.slice(6)}`;
      });
      const recoveryCodeHashes = recoveryCodes.map(recoveryCodeHash);
      const enrolled = await this.prisma.platformIdentity.updateMany({ where: { id: identity.id, mfaSecretEncrypted: null }, data: { mfaSecretEncrypted: encryptSecret(input.secret), mfaRecoveryCodeHashes: recoveryCodeHashes, mfaRequired: true } });
      if (enrolled.count !== 1) throw new ConflictException({ code: "MFA_ALREADY_ENROLLED", message: "An authenticator is already enrolled for this account." });
      await this.prisma.platformAuditEvent.create({ data: { actorId: identity.id, action: "PLATFORM_MFA_ENROLLED", targetType: "PlatformIdentity", targetId: identity.id } });
      return { enrolled: true, recoveryCodes };
    }
    const secret = encodeBase32(randomBytes(20));
    const issuer = "SoftTech Platform";
    const label = encodeURIComponent(`${issuer}:${identity.email}`);
    const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    return { secret, otpauthUri, account: { email: identity.email, fullName: identity.fullName } };
  }

  async signIn(input: { email: string; password: string; rememberMe?: boolean | undefined; code?: string | undefined }) {
    const identity = await this.verifiedIdentity(input.email, input.password);
    if (identity.mfaSecretEncrypted) {
      const code = input.code?.trim();
      let valid = Boolean(code && validTotp(decryptSecret(identity.mfaSecretEncrypted), code));
      if (!valid && code && /^\d{6}-\d{6}$/.test(code)) {
        const recoveryHash = recoveryCodeHash(code);
        if (identity.mfaRecoveryCodeHashes.includes(recoveryHash)) {
          const remainingHashes = identity.mfaRecoveryCodeHashes.filter((hash) => hash !== recoveryHash);
          const consumed = await this.prisma.platformIdentity.updateMany({ where: { id: identity.id, mfaRecoveryCodeHashes: { has: recoveryHash } }, data: { mfaRecoveryCodeHashes: { set: remainingHashes } } });
          valid = consumed.count === 1;
        }
      }
      if (!valid) throw new UnauthorizedException({ code: code ? "MFA_INVALID" : "MFA_REQUIRED", message: code ? "The authenticator or recovery code could not be verified." : "Enter a code from your authenticator app or a recovery code to continue." });
    }
    const expiresIn = input.rememberMe ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
    const session = await this.prisma.platformAuthSession.create({ data: { identityId: identity.id, expiresAt: new Date(Date.now() + expiresIn * 1000) } });
    const accessToken = await this.jwt.signAsync({ sub: identity.email, sid: session.id, identityId: identity.id, aud: "platform" }, { expiresIn });
    await this.prisma.platformAuditEvent.create({ data: { actorId: identity.id, action: "PLATFORM_SIGN_IN", targetType: "PlatformIdentity", targetId: identity.id } });
    return { accessToken, expiresIn, identity: { id: identity.id, fullName: identity.fullName, email: identity.email, role: identity.role, avatarUrl: identity.avatarUrl } };
  }

  async authenticate(identityId: string, sessionId: string) {
    const session = await this.prisma.platformAuthSession.findFirst({ where: { id: sessionId, identityId, revokedAt: null, expiresAt: { gt: new Date() }, identity: { active: true } }, include: { identity: { select: { id: true, fullName: true, email: true, role: true, avatarUrl: true } } } });
    if (!session) throw new UnauthorizedException({ code: "SESSION_EXPIRED", message: "Sign in again to continue." });
    await this.prisma.platformAuthSession.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
    return session.identity;
  }

  async revoke(identityId: string, sessionId: string) {
    await this.prisma.platformAuthSession.updateMany({ where: { id: sessionId, identityId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: identityId, action: "PLATFORM_SIGN_OUT", targetType: "PlatformIdentity", targetId: identityId } });
    return { signedOut: true };
  }
}
