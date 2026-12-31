import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client.js";
import { ObjectStorageService } from "../../core/object-storage.service.js";
import { PrismaService } from "../../prisma.service.js";

type AgreementInput = { tenantId: string; title: string; planName: string; amount: number; currency: string; scope: string; paymentTerms: string; validFrom: string; validUntil: string };

function pdfSafe(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?").replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)"); }
function createAgreementPdf(lines: string[]) {
  const wrapped = lines.flatMap((line) => { const cleanLine = line.replace(/\s+/g, " ").trim(); const pieces = cleanLine.match(/.{1,88}/g); return pieces?.length ? pieces : [""]; });
  const pages = Array.from({ length: Math.max(1, Math.ceil(wrapped.length / 48)) }, (_, index) => wrapped.slice(index * 48, index * 48 + 48));
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  pages.forEach((page, pageIndex) => { const content = page.map((line, lineIndex) => `BT /F1 ${pageIndex === 0 && lineIndex === 0 ? 16 : 10} Tf 48 ${790 - lineIndex * 15} Td (${pdfSafe(line)}) Tj ET`).join("\n"); objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + pageIndex * 2} 0 R >>`); objects.push(`<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`); });
  let pdf = "%PDF-1.4\n"; const offsets = [0]; objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf, "ascii")); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }); const xref = Buffer.byteLength(pdf, "ascii"); pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`; return Buffer.from(pdf, "ascii");
}

@Injectable()
export class PlatformAgreementsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  async list(tenantId?: string) {
    const data = await this.prisma.platformAgreementDocument.findMany({ where: tenantId ? { tenantId } : {}, orderBy: [{ createdAt: "desc" }], take: 200 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true } });
    const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  async create(actorId: string, input: AgreementInput) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true, name: true, code: true, status: true } });
    if (!tenant || tenant.status === "ARCHIVED") throw new BadRequestException({ code: "INSTITUTION_NOT_AVAILABLE" });
    const terms = { planName: input.planName, amount: input.amount, currency: input.currency, scope: input.scope, paymentTerms: input.paymentTerms, institution: tenant.name, institutionCode: tenant.code };
    const latest = await this.prisma.platformAgreementDocument.findFirst({ where: { tenantId: tenant.id }, orderBy: { version: "desc" }, select: { version: true } });
    const version = (latest?.version ?? 0) + 1;
    const lines = [`${input.title} · Version ${version}`, `Institution: ${tenant.name} (${tenant.code})`, `Plan: ${terms.planName}`, `Price: ${terms.amount.toLocaleString()} ${terms.currency}`, `Valid: ${new Date(input.validFrom).toISOString().slice(0, 10)} to ${new Date(input.validUntil).toISOString().slice(0, 10)}`, "Scope:", ...input.scope.match(/.{1,95}(?:\s|$)/g) ?? [input.scope], "Payment terms:", ...input.paymentTerms.match(/.{1,95}(?:\s|$)/g) ?? [input.paymentTerms], "Acceptance must be recorded by an authorized institution administrator."];
    const asset = await this.storage.uploadPrivate({ tenantId: tenant.id, purpose: "contract", mimeType: "application/pdf", resourceType: "raw", originalName: `agreement-v${version}.pdf`, buffer: createAgreementPdf(lines) });
    const data = await this.prisma.platformAgreementDocument.create({ data: { tenantId: tenant.id, assetId: asset.id, version, title: input.title, terms: terms as Prisma.InputJsonObject, validFrom: new Date(input.validFrom), validUntil: new Date(input.validUntil), createdById: actorId } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_AGREEMENT_GENERATED", targetType: "PlatformAgreementDocument", targetId: data.id, metadata: { tenantId: tenant.id, version, assetId: asset.id } } });
    return { data: { ...data, tenant } };
  }

  async issue(actorId: string, id: string) {
    const changed = await this.prisma.platformAgreementDocument.updateMany({ where: { id, status: "DRAFT" }, data: { status: "ISSUED" } });
    if (!changed.count) throw new ConflictException({ code: "AGREEMENT_NOT_DRAFT" });
    const data = await this.prisma.platformAgreementDocument.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_AGREEMENT_ISSUED", targetType: "PlatformAgreementDocument", targetId: id, metadata: { tenantId: data.tenantId, version: data.version } } });
    return { data };
  }

  async download(actorId: string, id: string, tenantId?: string) {
    const agreement = await this.prisma.platformAgreementDocument.findFirst({ where: { id, ...(tenantId ? { tenantId } : {}), status: { in: ["ISSUED", "ACCEPTED"] } }, select: { tenantId: true, assetId: true } });
    if (!agreement) throw new BadRequestException({ code: "AGREEMENT_NOT_AVAILABLE" });
    const grant = await this.storage.issueDownloadGrant(agreement.tenantId, agreement.assetId, 300);
    if (!grant) throw new BadRequestException({ code: "AGREEMENT_FILE_NOT_AVAILABLE" });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "INSTITUTION_AGREEMENT_DOWNLOAD_GRANTED", targetType: "PlatformAgreementDocument", targetId: id, metadata: { tenantId: agreement.tenantId, expiresAt: grant.expiresAt } } });
    return { data: grant };
  }
}
