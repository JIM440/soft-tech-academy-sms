import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "../../../prisma.service.js";
import { ObjectStorageService } from "../../../object-storage.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";

const managers = ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"];
const templateInput = z.object({ sectionId: z.string().uuid(), name: z.string().trim().min(2).max(120), kind: z.enum(["REPORT_CARD", "TRANSCRIPT"]), language: z.enum(["en", "fr"]), title: z.string().trim().min(2).max(160), showComments: z.boolean().default(true), showMarks: z.boolean().default(true) });
const actionInput = z.object({ resultRunId: z.string().uuid(), templateId: z.string().uuid(), language: z.enum(["en", "fr"]).optional() });

type Learner = { studentId: string; matricule: string; fullName: string; summary?: { overallPercent: number | null; overallGrade: string | null; rank: number | null; promotionEligible: boolean; honourRoll?: boolean; comments?: { en: string | null; fr: string | null }; subjects?: { name: string; averagePercent: number; grade: string | null }[] } | null; marks?: { assessmentId: string; score: number | null; competencyCode?: string | null; status: string }[] };
type Snapshot = { learners?: Learner[]; assessments?: { id: string; name: string; subject: { name: string } }[]; periodId?: string; classId?: string };

function clean(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?").replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)"); }
function makePdf(lines: string[]) {
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / 48)) }, (_, page) => lines.slice(page * 48, page * 48 + 48));
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  pages.forEach((pageLines, pageIndex) => { const text = pageLines.map((line, index) => `BT /F1 ${pageIndex === 0 && index === 0 ? 17 : 10} Tf 48 ${790 - index * 15} Td (${clean(line).slice(0, 110)}) Tj ET`).join("\n"); objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + pageIndex * 2} 0 R >>`); objects.push(`<< /Length ${Buffer.byteLength(text, "ascii")} >>\nstream\n${text}\nendstream`); });
  let output = "%PDF-1.4\n"; const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(output, "ascii")); output += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(output, "ascii"); output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(output, "ascii");
}
const crcTable = Array.from({ length: 256 }, (_, value) => { let c = value; for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(data: Buffer) { let crc = 0xffffffff; for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
function makeZip(files: { name: string; data: Buffer }[]) {
  const local: Buffer[] = []; const central: Buffer[] = []; let position = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8"); const crc = crc32(file.data); const head = Buffer.alloc(30 + name.length); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt32LE(0x0800, 6); head.writeUInt16LE(0, 8); head.writeUInt32LE(crc, 14); head.writeUInt32LE(file.data.length, 18); head.writeUInt32LE(file.data.length, 22); head.writeUInt16LE(name.length, 26); name.copy(head, 30); local.push(head, file.data);
    const record = Buffer.alloc(46 + name.length); record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x0800, 8); record.writeUInt32LE(crc, 16); record.writeUInt32LE(file.data.length, 20); record.writeUInt32LE(file.data.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(position, 42); name.copy(record, 46); central.push(record); position += head.length + file.data.length;
  }
  const centralBytes = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(position, 16); return Buffer.concat([...local, centralBytes, end]);
}

@ApiTags("school-reports")
@Controller("v1/reports")
@UseGuards(SchoolJwtGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  @Get("templates")
  async templates(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => ({ data: await tx.reportTemplate.findMany({ where: { tenantId: actor.tenantId, active: true }, orderBy: [{ section: { name: "asc" } }, { kind: "asc" }, { language: "asc" }] }) }));
  }

  @Post("templates")
  async saveTemplate(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.slice(0, 2).includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const parsed = templateInput.safeParse(raw); if (!parsed.success) throw new BadRequestException({ code: "INVALID_REPORT_TEMPLATE", issues: parsed.error.issues });
    return this.prisma.withTenantSerializable(actor.tenantId, async (tx) => { const section = await tx.academicSection.findFirst({ where: { id: parsed.data.sectionId, tenantId: actor.tenantId, state: "ACTIVE" }, select: { id: true } }); if (!section) throw new NotFoundException({ code: "SECTION_NOT_FOUND" }); const { title, showComments, showMarks, ...data } = parsed.data; const template = await tx.reportTemplate.create({ data: { tenantId: actor.tenantId, ...data, config: { title, showComments, showMarks }, createdBy: actor.memberId } }); await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "REPORT_TEMPLATE_CREATED", targetType: "ReportTemplate", targetId: template.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { sectionId: template.sectionId, kind: template.kind, language: template.language } } }); return { data: template }; });
  }

  @Post("preview")
  @ApiOperation({ summary: "Preview a report from the latest approved result snapshot" })
  async preview(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); const input = actionInput.safeParse(raw); if (!input.success) throw new BadRequestException({ code: "INVALID_REPORT_PREVIEW" });
    return this.loadReport(actor.tenantId, input.data.resultRunId, input.data.templateId, input.data.language);
  }

  @Post("issue")
  @ApiOperation({ summary: "Generate, privately store and record report cards or transcripts" })
  async issue(@Req() request: SchoolRequest, @Body() raw: unknown) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); const input = actionInput.safeParse(raw); if (!input.success) throw new BadRequestException({ code: "INVALID_REPORT_ISSUANCE" });
    const result = await this.loadReport(actor.tenantId, input.data.resultRunId, input.data.templateId, input.data.language); const report = result.data;
    const { template, snapshot, learners, language } = report; if (!learners.length) throw new BadRequestException({ code: "REPORT_HAS_NO_LEARNERS" });
    const assessments = snapshot.assessments ?? []; const files = learners.map((learner) => { const config = template.config as { title: string; showComments: boolean; showMarks: boolean }; const lines = [config.title, `${learner.fullName} · ${learner.matricule}`, `${template.kind === "TRANSCRIPT" ? "Transcript" : "Report card"} · ${language.toUpperCase()}`, `Overall: ${learner.summary?.overallPercent ?? "—"}% · Grade: ${learner.summary?.overallGrade ?? "—"}`, `Rank: ${learner.summary?.rank ?? "—"} · Promotion: ${learner.summary?.promotionEligible ? "Eligible" : "Not eligible"}`, `Honour roll: ${learner.summary?.honourRoll ? "Eligible" : "—"}`]; if (config.showComments) { const comment = learner.summary?.comments?.[language]; if (comment) lines.push("Academic comment:", comment); } if (config.showMarks) { for (const subject of learner.summary?.subjects ?? []) lines.push(`${subject.name}: ${subject.averagePercent}%${subject.grade ? ` · ${subject.grade}` : ""}`); if (template.kind === "TRANSCRIPT") for (const mark of learner.marks ?? []) { const assessment = assessments.find((entry) => entry.id === mark.assessmentId); lines.push(`${assessment?.subject.name ?? "Subject"} · ${assessment?.name ?? "Assessment"}: ${mark.score ?? mark.competencyCode ?? mark.status}`); } } return { name: `${learner.matricule.replace(/[^a-z0-9_-]/gi, "_")}-${template.kind.toLowerCase()}.pdf`, data: makePdf(lines) }; });
    const archive = makeZip(files); const filename = `${template.kind.toLowerCase()}-${Date.now()}.zip`; const asset = await this.storage.uploadPrivate({ tenantId: actor.tenantId, purpose: template.kind === "TRANSCRIPT" ? "transcript" : "report-card", mimeType: "application/zip", resourceType: "raw", originalName: filename, buffer: archive });
    const issuance = await this.prisma.withTenantSerializable(actor.tenantId, async (tx) => { const row = await tx.reportIssuance.create({ data: { tenantId: actor.tenantId, sectionId: template.sectionId, resultRunId: input.data.resultRunId, templateId: template.id, snapshotVersion: report.snapshotVersion, language, format: "ZIP", assetId: asset.id, learnerCount: learners.length, issuedBy: actor.memberId } }); await tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "REPORT_ISSUED", targetType: "ReportIssuance", targetId: row.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { kind: template.kind, language, learnerCount: learners.length, snapshotVersion: report.snapshotVersion } } }); return row; });
    return { data: issuance };
  }

  @Get("issuances")
  async issuances(@Req() request: SchoolRequest) { const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); return this.prisma.withTenant(actor.tenantId, async (tx) => ({ data: await tx.reportIssuance.findMany({ where: { tenantId: actor.tenantId }, include: { template: { select: { name: true, kind: true } }, resultRun: { select: { schoolClass: { select: { name: true } }, period: { select: { name: true, academicYear: { select: { name: true } } } } } }, section: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }) })); }

  @Post("issuances/:id/download")
  async download(@Req() request: SchoolRequest, @Param("id") id: string) { const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" }); const row = await this.prisma.withTenant(actor.tenantId, (tx) => tx.reportIssuance.findFirst({ where: { tenantId: actor.tenantId, id }, select: { assetId: true } })); if (!row) throw new NotFoundException({ code: "REPORT_ISSUANCE_NOT_FOUND" }); const grant = await this.storage.issueDownloadGrant(actor.tenantId, row.assetId, 300); if (!grant) throw new NotFoundException({ code: "REPORT_FILE_NOT_FOUND" }); await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "REPORT_DOWNLOAD_GRANTED", targetType: "ReportIssuance", targetId: id, requestId: request.headers["x-request-id"] ?? "not-provided" } })); return { data: grant }; }

  private async loadReport(tenantId: string, resultRunId: string, templateId: string, language?: "en" | "fr") {
    return this.prisma.withTenant(tenantId, async (tx) => { const run = await tx.resultRun.findFirst({ where: { id: resultRunId, tenantId, status: { in: ["APPROVED", "PUBLISHED"] } }, select: { id: true, sectionId: true, status: true, version: true, snapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, sectionId: true, payload: true } } } }); const template = await tx.reportTemplate.findFirst({ where: { id: templateId, tenantId, active: true }, select: { id: true, sectionId: true, kind: true, language: true, name: true, config: true } }); const latest = run?.snapshots[0]; if (!run || !template || !latest || run.sectionId !== template.sectionId || latest.sectionId !== run.sectionId) throw new NotFoundException({ code: "REPORT_SOURCE_NOT_FOUND", message: "Choose an approved result snapshot and a template from the same section." }); const expectedVersion = run.status === "PUBLISHED" ? run.version - 1 : run.version; if (latest.version !== expectedVersion) throw new BadRequestException({ code: "REPORT_SNAPSHOT_STALE", message: "The current result is not backed by its latest approved snapshot." }); const payload = latest.payload as Snapshot; const selectedLanguage = language ?? template.language as "en" | "fr"; return { data: { template, snapshotVersion: latest.version, language: selectedLanguage, learnerCount: payload.learners?.length ?? 0, snapshot: payload, learners: (payload.learners ?? []).map((learner) => ({ ...learner, summary: learner.summary ?? null, marks: learner.marks ?? [] })) } }; });
  }
}
