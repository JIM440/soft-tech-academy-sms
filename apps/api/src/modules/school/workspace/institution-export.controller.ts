import { BadRequestException, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../../prisma.service.js";
import { ObjectStorageService } from "../../../object-storage.service.js";
import { SchoolJwtGuard, type SchoolRequest } from "../../auth/auth.guard.js";

const managers = ["SCHOOL_ADMIN", "PRINCIPAL"];
const crcTable = Array.from({ length: 256 }, (_, value) => { let crc = value; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1; return crc >>> 0; });
function crc32(data: Buffer) { let crc = 0xffffffff; for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
function makeZip(files: { name: string; data: Buffer }[]) {
  const local: Buffer[] = []; const central: Buffer[] = []; let position = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8"); const crc = crc32(file.data); const head = Buffer.alloc(30 + name.length);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt32LE(crc, 14); head.writeUInt32LE(file.data.length, 18); head.writeUInt32LE(file.data.length, 22); head.writeUInt16LE(name.length, 26); name.copy(head, 30); local.push(head, file.data);
    const record = Buffer.alloc(46 + name.length); record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x0800, 8); record.writeUInt32LE(crc, 16); record.writeUInt32LE(file.data.length, 20); record.writeUInt32LE(file.data.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(position, 42); name.copy(record, 46); central.push(record); position += head.length + file.data.length;
  }
  const centralBytes = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(position, 16); return Buffer.concat([...local, centralBytes, end]);
}

@ApiTags("institution-export")
@ApiBearerAuth()
@Controller("v1/institution-exports")
@UseGuards(SchoolJwtGuard)
export class InstitutionExportController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  @Post()
  @ApiOperation({ summary: "Create a complete tenant scoped institution archive and record issuance" })
  async create(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const tenantId = actor.tenantId;
    const data = await this.prisma.withTenant(tenantId, async (tx) => {
      const [tenant, members, sections, years, classes, students, enrollments, subjects, offerings, periods, assessments, marks, runs, snapshots, policies, comments, templates, issuances, councilSessions, councilDecisions, parentAccess, feeAccounts, feePayments, requests, auditEvents, media, files] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId }, select: { id: true, code: true, slug: true, name: true, town: true, region: true, division: true, status: true, listedPublicly: true, verifiedAt: true, createdAt: true, updatedAt: true } }),
        tx.tenantMember.findMany({ where: { tenantId }, select: { id: true, email: true, fullName: true, role: true, status: true, mustResetPassword: true, version: true, createdAt: true, updatedAt: true } }),
        tx.academicSection.findMany({ where: { tenantId } }), tx.academicYear.findMany({ where: { tenantId } }), tx.schoolClass.findMany({ where: { tenantId } }),
        tx.student.findMany({ where: { tenantId } }), tx.enrollment.findMany({ where: { tenantId } }), tx.subject.findMany({ where: { tenantId } }), tx.subjectOffering.findMany({ where: { tenantId } }),
        tx.academicPeriod.findMany({ where: { tenantId } }), tx.assessment.findMany({ where: { tenantId } }), tx.mark.findMany({ where: { tenantId } }), tx.resultRun.findMany({ where: { tenantId } }),
        tx.resultSnapshot.findMany({ where: { tenantId } }), tx.gradingPolicy.findMany({ where: { tenantId } }), tx.academicComment.findMany({ where: { tenantId } }),
        tx.reportTemplate.findMany({ where: { tenantId } }), tx.reportIssuance.findMany({ where: { tenantId } }), tx.classCouncilSession.findMany({ where: { tenantId } }),
        tx.classCouncilDecision.findMany({ where: { session: { tenantId } } }), tx.parentStudentAccess.findMany({ where: { tenantId } }), tx.feeAccount.findMany({ where: { tenantId } }),
        tx.feePayment.findMany({ where: { tenantId } }), tx.schoolRequest.findMany({ where: { tenantId } }), tx.auditEvent.findMany({ where: { tenantId } }),
        tx.mediaAsset.findMany({ where: { tenantId }, select: { id: true, resourceType: true, mimeType: true, bytes: true, checksum: true, visibility: true, purpose: true, originalName: true, createdAt: true } }),
        tx.mediaAsset.findMany({ where: { tenantId, visibility: { in: ["PRIVATE", "AUTHENTICATED"] }, purpose: { not: "export" } }, select: { id: true, originalName: true } }),
      ]);
      return { tenant, members, sections, years, classes, students, enrollments, subjects, offerings, periods, assessments, marks, runs, snapshots, policies, comments, templates, issuances, councilSessions, councilDecisions, parentAccess, feeAccounts, feePayments, requests, auditEvents, media, files };
    });
    if (!data.tenant) throw new NotFoundException({ code: "TENANT_NOT_AVAILABLE" });
    const counts: Record<string, number> = {};
    for (const [name, value] of Object.entries(data)) if (Array.isArray(value) && name !== "files") counts[name] = value.length;
    counts.privateFiles = data.files.length;
    const generatedAt = new Date().toISOString();
    const entries = Object.entries(data).filter(([name]) => name !== "files").map(([name, value]) => ({ name: `data/${name}.json`, data: Buffer.from(JSON.stringify(value, (_key, item: unknown) => typeof item === "bigint" ? item.toString() : item, 2), "utf8") }));
    entries.unshift({ name: "manifest.json", data: Buffer.from(JSON.stringify({ format: "softtech-institution-export", version: 1, tenant: { id: data.tenant.id, code: data.tenant.code, name: data.tenant.name }, generatedAt, generatedBy: actor.memberId, counts, notes: ["Tenant member password hashes and authentication sessions are excluded.", "Private file contents are included under private-files; previous export archives are excluded."] }, null, 2), "utf8") });
    for (const file of data.files) {
      const stored = await this.storage.readPrivateBuffer(tenantId, file.id);
      if (stored) entries.push({ name: `private-files/${file.id}-${(stored.originalName ?? "file").replace(/[^a-z0-9._-]/gi, "_").slice(0, 100)}`, data: stored.buffer });
    }
    const archive = makeZip(entries);
    if (archive.byteLength > 20 * 1024 * 1024) throw new BadRequestException({ code: "INSTITUTION_EXPORT_TOO_LARGE", message: "This institution export exceeds the 20 MB private archive limit." });
    const filename = `institution-export-${data.tenant.code.toLowerCase()}-${generatedAt.slice(0, 10)}.zip`;
    const asset = await this.storage.uploadPrivate({ tenantId, purpose: "export", mimeType: "application/zip", resourceType: "raw", originalName: filename, buffer: archive });
    await this.prisma.withTenant(tenantId, (tx) => tx.auditEvent.create({ data: { tenantId, actorId: actor.memberId, action: "INSTITUTION_EXPORT_ISSUED", targetType: "MediaAsset", targetId: asset.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { filename, bytes: archive.byteLength, counts } } }));
    return { data: { id: asset.id, filename, bytes: archive.byteLength, createdAt: asset.createdAt, counts } };
  }

  @Get()
  async history(@Req() request: SchoolRequest) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    return this.prisma.withTenant(actor.tenantId, async (tx) => ({ data: await tx.mediaAsset.findMany({ where: { tenantId: actor.tenantId, purpose: "export" }, select: { id: true, originalName: true, bytes: true, checksum: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 100 }).then((rows) => rows.map((row) => ({ ...row, bytes: row.bytes.toString() }))) }));
  }

  @Post(":id/download")
  async download(@Req() request: SchoolRequest, @Param("id") id: string) {
    const actor = request.principal!; if (!managers.includes(actor.role)) throw new ForbiddenException({ code: "ROLE_FORBIDDEN" });
    const asset = await this.prisma.withTenant(actor.tenantId, (tx) => tx.mediaAsset.findFirst({ where: { tenantId: actor.tenantId, id, purpose: "export" }, select: { id: true } }));
    if (!asset) throw new NotFoundException({ code: "INSTITUTION_EXPORT_NOT_FOUND" });
    const grant = await this.storage.issueDownloadGrant(actor.tenantId, asset.id, 300); if (!grant) throw new NotFoundException({ code: "INSTITUTION_EXPORT_FILE_NOT_FOUND" });
    await this.prisma.withTenant(actor.tenantId, (tx) => tx.auditEvent.create({ data: { tenantId: actor.tenantId, actorId: actor.memberId, action: "INSTITUTION_EXPORT_DOWNLOAD_GRANTED", targetType: "MediaAsset", targetId: asset.id, requestId: request.headers["x-request-id"] ?? "not-provided", metadata: { expiresAt: grant.expiresAt } } }));
    return { data: grant };
  }
}
