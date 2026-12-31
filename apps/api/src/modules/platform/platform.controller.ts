import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../../prisma.service.js";
import { ObjectStorageService } from "../../object-storage.service.js";
import { PlatformJwtGuard, type PlatformRequest } from "../auth/platform-auth.guard.js";
import type { Prisma } from "../../generated/prisma/client.js";

const offerStatus = z.enum(["NEW", "CONTACTED", "QUALIFIED", "DECLINED", "CONVERTED"]);
const tenantStatus = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"]);
const quoteStatus = z.enum(["DRAFT", "SENT", "ACCEPTED", "DECLINED", "EXPIRED"]);
const parsePage = (value: string | undefined, fallback: number, max: number) => Math.min(max, Math.max(1, Number.parseInt(value ?? String(fallback), 10) || fallback));
const websiteType = z.enum(["FEATURE", "TESTIMONIAL", "METRIC"]);
const websiteStatus = z.enum(["DRAFT", "PUBLISHED", "HIDDEN"]);
function pdfSafe(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "?").replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)"); }
function createAgreementPdf(lines: string[]) {
  const wrapped = lines.flatMap((line) => { const cleanLine = line.replace(/\s+/g, " ").trim(); const pieces = cleanLine.match(/.{1,88}/g); return pieces?.length ? pieces : [""]; });
  const pages = Array.from({ length: Math.max(1, Math.ceil(wrapped.length / 48)) }, (_, index) => wrapped.slice(index * 48, index * 48 + 48));
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  pages.forEach((page, pageIndex) => { const content = page.map((line, lineIndex) => `BT /F1 ${pageIndex === 0 && lineIndex === 0 ? 16 : 10} Tf 48 ${790 - lineIndex * 15} Td (${pdfSafe(line)}) Tj ET`).join("\n"); objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + pageIndex * 2} 0 R >>`); objects.push(`<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`); });
  let pdf = "%PDF-1.4\n"; const offsets = [0]; objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf, "ascii")); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }); const xref = Buffer.byteLength(pdf, "ascii"); pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`; return Buffer.from(pdf, "ascii");
}

@ApiTags("platform-operations")
@ApiBearerAuth()
@Controller("v1/platform")
@UseGuards(PlatformJwtGuard)
export class PlatformController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(ObjectStorageService) private readonly storage: ObjectStorageService) {}

  private async withActivityNames<T extends { targetType: string; targetId: string | null; metadata: Prisma.JsonValue | null }>(events: T[]) {
    const metadataFor = (event: T) => event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata as Record<string, Prisma.JsonValue> : {};
    const tenantIds = [...new Set(events.flatMap((event) => { const metadata = metadataFor(event); const tenantId = metadata.tenantId; return [...(event.targetType === "Tenant" && event.targetId ? [event.targetId] : []), ...(typeof tenantId === "string" ? [tenantId] : [])]; }))];
    const identityIds = [...new Set(events.flatMap((event) => event.targetType === "PlatformIdentity" && event.targetId ? [event.targetId] : []))];
    const [tenants, identities] = await Promise.all([
      tenantIds.length ? this.prisma.tenant.findMany({ where: { id: { in: tenantIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
      identityIds.length ? this.prisma.platformIdentity.findMany({ where: { id: { in: identityIds } }, select: { id: true, fullName: true } }) : Promise.resolve([]),
    ]);
    const tenantNames = new Map(tenants.map(({ id, name }) => [id, name]));
    const identityNames = new Map(identities.map(({ id, fullName }) => [id, fullName]));
    const metadataNameKeys = ["institutionName", "fullName", "name", "title", "planName", "partnerName", "category", "backupReference", "slug", "reference", "matricule"];
    return events.map((event) => {
      const metadata = metadataFor(event);
      const tenantId = metadata.tenantId;
      const tenantName = typeof tenantId === "string" ? tenantNames.get(tenantId) : undefined;
      const metadataName = metadataNameKeys.map((key) => metadata[key]).find((value): value is string => typeof value === "string" && value.trim().length > 0);
      const typeName = event.targetType.replace(/^Platform/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
      const targetName = event.targetType === "Tenant" && event.targetId ? tenantNames.get(event.targetId)
        : event.targetType === "PlatformIdentity" && event.targetId ? identityNames.get(event.targetId)
        : metadataName ?? tenantName ?? typeName;
      return { ...event, targetName };
    });
  }

  private allow(request: PlatformRequest, roles: string[]) {
    if (!request.principal || !roles.includes(request.principal.role)) throw new ForbiddenException({ code: "PLATFORM_ROLE_REQUIRED" });
    return request.principal;
  }

  @Patch("me")
  async updateMyProfile(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = request.principal;
    if (!actor) throw new ForbiddenException({ code: "PLATFORM_ROLE_REQUIRED" });
    const parsed = z.object({ fullName: z.string().trim().min(2).max(160), avatarUrl: z.union([z.string().url().max(500), z.literal("")]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PROFILE" });
    const avatarUrl = parsed.data.avatarUrl.trim();
    if (avatarUrl && !avatarUrl.startsWith("https://")) throw new BadRequestException({ code: "INVALID_PROFILE_IMAGE_URL" });
    const identity = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformIdentity.update({ where: { id: actor.id }, data: { fullName: parsed.data.fullName, avatarUrl: avatarUrl || null }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, avatarUrl: true, createdAt: true } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_PROFILE_UPDATED", targetType: "PlatformIdentity", targetId: actor.id, metadata: { fullNameChanged: updated.fullName !== actor.fullName, avatarChanged: true } } });
      return updated;
    });
    return { data: identity };
  }

  @Get("website-content")
  async websiteContent(@Req() request: PlatformRequest, @Query("type") typeInput?: string, @Query("status") statusInput?: string, @Query("query") queryInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const type = websiteType.safeParse(typeInput); const status = websiteStatus.safeParse(statusInput); const query = queryInput?.trim().slice(0, 120) ?? "";
    const data = await this.prisma.platformWebsiteContent.findMany({ where: { ...(type.success ? { type: type.data } : {}), ...(status.success ? { status: status.data } : {}), ...(query ? { slug: { contains: query, mode: "insensitive" } } : {}) }, orderBy: [{ type: "asc" }, { position: "asc" }, { slug: "asc" }] });
    return { data };
  }

  @Get("website-media")
  websiteMedia(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const data = (process.env.PUBLIC_MEDIA_APPROVED_PATHS ?? "").split(",").map((item) => item.trim()).filter((item) => /^\/reference\/[a-zA-Z0-9._/-]+$/.test(item) && !item.includes(".."));
    return { data };
  }

  @Get("website-content/:id/revisions")
  async websiteContentRevisions(@Req() request: PlatformRequest, @Param("id") id: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const data = await this.prisma.platformWebsiteContentRevision.findMany({ where: { websiteContentId: id }, orderBy: { version: "desc" }, take: 50, select: { id: true, version: true, status: true, position: true, payload: true, changedById: true, createdAt: true } });
    return { data };
  }

  @Post("website-content")
  async createWebsiteContent(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ type: websiteType, slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), position: z.number().int().min(0).max(10000).default(0), payload: z.record(z.string(), z.unknown()) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_WEBSITE_CONTENT" });
    const data = await this.prisma.platformWebsiteContent.create({ data: { ...parsed.data, payload: parsed.data.payload as Prisma.InputJsonObject, updatedById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "WEBSITE_CONTENT_DRAFT_CREATED", targetType: "PlatformWebsiteContent", targetId: data.id, metadata: { type: data.type, slug: data.slug } } });
    return { data };
  }

  @Patch("website-content/:id")
  async updateWebsiteContent(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ expectedVersion: z.number().int().positive(), restoreVersion: z.number().int().positive().optional(), position: z.number().int().min(0).max(10000).optional(), payload: z.record(z.string(), z.unknown()).optional(), status: websiteStatus.optional() }).refine((value) => value.restoreVersion !== undefined ? value.position === undefined && value.payload === undefined && value.status === undefined : value.position !== undefined || value.payload !== undefined || value.status !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_WEBSITE_CONTENT_UPDATE" });
    if (parsed.data.status === "PUBLISHED" && actor.role !== "SUPER_ADMIN") throw new ForbiddenException({ code: "SUPER_ADMIN_PUBLICATION_REQUIRED" });
    const data = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.platformWebsiteContent.findUnique({ where: { id } });
      if (!existing) throw new BadRequestException({ code: "WEBSITE_CONTENT_NOT_FOUND" });
      if (existing.version !== parsed.data.expectedVersion) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT", currentVersion: existing.version });
      const revision = parsed.data.restoreVersion === undefined ? null : await tx.platformWebsiteContentRevision.findUnique({ where: { websiteContentId_version: { websiteContentId: id, version: parsed.data.restoreVersion } } });
      if (parsed.data.restoreVersion !== undefined && !revision) throw new BadRequestException({ code: "WEBSITE_CONTENT_REVISION_NOT_FOUND" });
      const nextPayload = revision?.payload ?? parsed.data.payload ?? existing.payload;
      const nextStatus = revision ? "DRAFT" : parsed.data.status;
      if (nextStatus === "PUBLISHED") this.validateWebsitePublication(existing.type, existing.slug, nextPayload);
      const updated = await tx.platformWebsiteContent.updateMany({ where: { id, version: parsed.data.expectedVersion }, data: { ...(revision ? { payload: revision.payload as Prisma.InputJsonObject, position: revision.position, status: "DRAFT" as const } : { ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}), ...(parsed.data.payload ? { payload: parsed.data.payload as Prisma.InputJsonObject } : {}), ...(parsed.data.status ? { status: parsed.data.status } : {}) }), version: { increment: 1 }, updatedById: actor.id } });
      if (!updated.count) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT" });
      await tx.platformWebsiteContentRevision.create({ data: { websiteContentId: id, version: existing.version, status: existing.status, position: existing.position, payload: existing.payload as Prisma.InputJsonValue, changedById: actor.id } });
      const restored = await tx.platformWebsiteContent.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: revision ? "WEBSITE_CONTENT_RESTORED" : `WEBSITE_CONTENT_${restored.status}`, targetType: "PlatformWebsiteContent", targetId: id, metadata: { type: restored.type, slug: restored.slug, version: restored.version, ...(revision ? { restoredVersion: parsed.data.restoreVersion } : {}) } } });
      return restored;
    });
    return { data };
  }

  private validateWebsitePublication(type: "FEATURE" | "TESTIMONIAL" | "METRIC", slug: string, payload: unknown) {
    const value = z.record(z.string(), z.unknown()).safeParse(payload);
    if (!value.success) throw new BadRequestException({ code: "WEBSITE_CONTENT_INVALID_PAYLOAD" });
    const localized = (key: string) => z.object({ en: z.string().trim().min(1), fr: z.string().trim().min(1) }).safeParse(value.data[key]).success;
    if (type === "FEATURE") {
      const approvedFeatureIds = new Set(["student-records", "teacher-assignments", "classes-and-subjects", "marks-and-results", "parent-results"]);
      if (!approvedFeatureIds.has(slug)) throw new BadRequestException({ code: "FEATURE_NOT_RELEASED", message: "This feature is not in the approved public capability registry." });
      const capabilities = z.array(z.string()).min(1).safeParse(value.data.capabilityIds);
      if (!capabilities.success || capabilities.data.some((capability) => capability !== slug)) throw new BadRequestException({ code: "CAPABILITY_REGISTRY_MISMATCH", message: "Feature claims must match the approved public capability identifier." });
      const unsupported = value.data.unsupportedCapabilities;
      if (Array.isArray(unsupported) && unsupported.length) throw new BadRequestException({ code: "UNSUPPORTED_FEATURE_CLAIM", message: "Remove unsupported capabilities before publication." });
      if (!localized("title") || !localized("summary") || !localized("limits")) throw new BadRequestException({ code: "FEATURE_TRANSLATIONS_REQUIRED", message: "English and French title, summary, and current limits are required." });
      return;
    }
    if (type === "METRIC") {
      const value = z.object({ label: z.object({ en: z.string().trim().min(2).max(120), fr: z.string().trim().min(2).max(120) }), value: z.union([z.string().trim().min(1).max(80), z.number().finite().nonnegative()]), source: z.string().trim().min(4).max(300), verifiedAt: z.string().datetime({ offset: true }), metricApprovalRecord: z.string().trim().min(4).max(180), publicDisclosure: z.literal(true) }).safeParse(payload);
      if (!value.success || new Date(value.data.verifiedAt).getTime() > Date.now()) throw new BadRequestException({ code: "PUBLIC_METRIC_APPROVAL_REQUIRED", message: "Metrics require bilingual labels, a non-sensitive value, source, past verification date, approval reference, and public disclosure." });
      return;
    }
    const required = ["fullName", "role", "institution", "quote", "mediaApprovalRecord", "imageAlt"];
    const mediaPath = z.string().regex(/^\/reference\/[a-zA-Z0-9._/-]+$/).safeParse(value.data.imageUrl);
    const approvedMedia = new Set((process.env.PUBLIC_MEDIA_APPROVED_PATHS ?? "").split(",").map((item) => item.trim()).filter(Boolean));
    if (required.some((key) => !z.string().trim().min(2).safeParse(value.data[key]).success) || value.data.publicationConsent !== true || !localized("quoteTranslation") || !mediaPath.success || mediaPath.data.includes("..") || !approvedMedia.has(mediaPath.data)) throw new BadRequestException({ code: "TESTIMONIAL_APPROVAL_REQUIRED", message: "Full attribution, approved English and French copy, an allowlisted public image, its alt text, a consent record, and publication consent are required." });
  }

  @Get("overview")
  async overview(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const now = new Date();
    const approaching = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [tenantHistory, operatorHistory, tenantBaseline, operatorBaseline] = await Promise.all([
      this.prisma.tenant.findMany({ where: { createdAt: { gte: historyStart } }, select: { createdAt: true } }),
      this.prisma.platformIdentity.findMany({ where: { createdAt: { gte: historyStart } }, select: { createdAt: true } }),
      this.prisma.tenant.count({ where: { createdAt: { lt: historyStart } } }),
      this.prisma.platformIdentity.count({ where: { createdAt: { lt: historyStart } } }),
    ]);
    const growth = Array.from({ length: 6 }, (_, offset) => {
      const monthStart = new Date(Date.UTC(historyStart.getUTCFullYear(), historyStart.getUTCMonth() + offset, 1));
      const monthEnd = new Date(Date.UTC(historyStart.getUTCFullYear(), historyStart.getUTCMonth() + offset + 1, 1));
      return {
        month: monthStart.toLocaleString("en", { month: "short", timeZone: "UTC" }),
        institutions: tenantBaseline + tenantHistory.filter(({ createdAt }) => createdAt < monthEnd).length,
        platformAdmins: operatorBaseline + operatorHistory.filter(({ createdAt }) => createdAt < monthEnd).length,
      };
    });
    const activeTenantIds = await this.prisma.tenant.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
    let activeEnrollments = 0; let activeTeachers = 0;
    for (let offset = 0; offset < activeTenantIds.length; offset += 10) {
      const counts = await Promise.all(activeTenantIds.slice(offset, offset + 10).map(async ({ id }) => {
        const [students, teachers] = await this.prisma.withTenant(id, async (tx) => Promise.all([
          tx.enrollment.groupBy({ by: ["studentId"], where: { tenantId: id, status: "ACTIVE" } }),
          tx.tenantMember.count({ where: { tenantId: id, role: "TEACHER", status: "ACTIVE" } }),
        ]));
        return { students: students.length, teachers };
      }));
      activeEnrollments += counts.reduce((sum, item) => sum + item.students, 0);
      activeTeachers += counts.reduce((sum, item) => sum + item.teachers, 0);
    }
    const [institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, pendingPayments, expiringSubscriptions, overdueSubscriptions, recentActivity] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { status: "ACTIVE" } }),
      this.prisma.tenant.count({ where: { status: "PENDING" } }),
      this.prisma.introductoryOfferRequest.count({ where: { status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } } }),
      this.prisma.introductoryOfferRequest.count(),
      this.prisma.platformPaymentApproval.count({ where: { status: "PENDING" } }),
      this.prisma.platformSubscription.count({ where: { status: "ACTIVE", endsAt: { gt: now, lte: approaching } } }),
      this.prisma.platformSubscription.count({ where: { status: "ACTIVE", endsAt: { lte: now } } }),
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { actor: { select: { fullName: true, email: true } } } }),
    ]);
    return { data: { institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, activeEnrollments, activeTeachers, pendingPayments, expiringSubscriptions, overdueSubscriptions, recentActivity: await this.withActivityNames(recentActivity), growth } };
  }

  @Get("resource-usage")
  async resourceUsage(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = tenantStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { code: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, name: true, code: true, town: true, status: true } }),
      this.prisma.tenant.count({ where }),
    ]);
    const since = new Date(Date.now() - 30 * 86400_000);
    const data = [];
    for (let offset = 0; offset < tenants.length; offset += 10) {
      const group = await Promise.all(tenants.slice(offset, offset + 10).map(async (tenant) => {
        const [school, subscription, approvedPayments, pendingPayments] = await Promise.all([
          this.prisma.withTenant(tenant.id, async (tx) => {
            const [students, activeEnrollments, staff, activeStaff, enrollments, media, recentActivity] = await Promise.all([
              tx.student.count({ where: { tenantId: tenant.id } }),
              tx.enrollment.groupBy({ by: ["studentId"], where: { tenantId: tenant.id, status: "ACTIVE" } }),
              tx.tenantMember.count({ where: { tenantId: tenant.id } }),
              tx.tenantMember.count({ where: { tenantId: tenant.id, status: "ACTIVE" } }),
              tx.enrollment.count({ where: { tenantId: tenant.id } }),
              tx.mediaAsset.aggregate({ where: { tenantId: tenant.id }, _sum: { bytes: true }, _count: { _all: true } }),
              tx.auditEvent.count({ where: { tenantId: tenant.id, createdAt: { gte: since } } }),
            ]);
            return { students, activeStudents: activeEnrollments.length, staff, activeStaff, enrollments, uploadedFiles: media._count._all, storedBytes: String(media._sum.bytes ?? 0n), activityLast30Days: recentActivity };
          }),
          this.prisma.platformSubscription.findFirst({ where: { tenantId: tenant.id }, orderBy: [{ createdAt: "desc" }, { version: "desc" }], select: { planName: true, amount: true, currency: true, status: true, endsAt: true } }),
          this.prisma.platformPaymentApproval.aggregate({ where: { tenantId: tenant.id, status: "APPROVED" }, _sum: { amount: true }, _count: { _all: true } }),
          this.prisma.platformPaymentApproval.count({ where: { tenantId: tenant.id, status: "PENDING" } }),
        ]);
        return { ...tenant, ...school, subscription: subscription ? { ...subscription, amount: String(subscription.amount) } : null, approvedPaymentCount: approvedPayments._count._all, approvedPaymentAmount: String(approvedPayments._sum.amount ?? 0), pendingPaymentCount: pendingPayments };
      }));
      data.push(...group);
    }
    return { data, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), periodDays: 30 };
  }

  @Get("institutions")
  async institutions(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 10, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = tenantStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { code: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.tenant.findMany({ where, orderBy: [{ createdAt: "desc" }, { name: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, name: true, code: true, slug: true, town: true, region: true, status: true, listedPublicly: true, verifiedAt: true, createdAt: true } }),
      this.prisma.tenant.count({ where }),
    ]);
    return { data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Post("institutions")
  async createInstitution(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({
      name: z.string().trim().min(2).max(180),
      code: z.string().trim().min(2).max(32).regex(/^[A-Z0-9-]+$/),
      slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      town: z.string().trim().min(2).max(100),
      region: z.string().trim().min(2).max(100),
      division: z.string().trim().min(2).max(100),
    }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_INSTITUTION" });
    const duplicate = await this.prisma.tenant.findFirst({ where: { OR: [{ code: parsed.data.code }, { slug: parsed.data.slug }] }, select: { id: true } });
    if (duplicate) throw new ConflictException({ code: "INSTITUTION_IDENTIFIER_IN_USE", message: "That institution code or public slug is already in use." });
    const tenant = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tenant.create({ data: { ...parsed.data, status: "PENDING", listedPublicly: false } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_ONBOARDED", targetType: "Tenant", targetId: created.id, metadata: { code: created.code, slug: created.slug, status: created.status } } });
      return created;
    });
    return { data: { id: tenant.id, name: tenant.name, code: tenant.code, slug: tenant.slug, town: tenant.town, region: tenant.region, status: tenant.status, listedPublicly: tenant.listedPublicly, verifiedAt: tenant.verifiedAt, createdAt: tenant.createdAt } };
  }

  @Get("students")
  async platformStudents(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN"]);
    if (!tenantId || !z.string().uuid().safeParse(tenantId).success) throw new BadRequestException({ code: "INSTITUTION_REQUIRED", message: "Choose an institution before viewing its student records." });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, code: true } });
    if (!tenant) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 100);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = z.enum(["ACTIVE", "ARCHIVED", "GRADUATED"]).safeParse(statusInput);
    const where = { tenantId, ...(status.success ? { lifecycleStatus: status.data } : {}), ...(query ? { OR: [{ givenName: { contains: query, mode: "insensitive" as const } }, { familyName: { contains: query, mode: "insensitive" as const } }, { matricule: { contains: query, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await this.prisma.withTenant(tenantId, async (tx) => Promise.all([
      tx.student.findMany({ where, orderBy: [{ familyName: "asc" }, { givenName: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, matricule: true, givenName: true, familyName: true, lifecycleStatus: true, enrollments: { orderBy: { version: "desc" }, take: 1, select: { schoolClass: { select: { name: true } }, academicYear: { select: { name: true } } } } } }),
      tx.student.count({ where }),
    ]));
    return { institution: tenant, data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Patch("students/:tenantId/:id")
  async updatePlatformStudent(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    if (!z.string().uuid().safeParse(tenantId).success || !z.string().uuid().safeParse(id).success) throw new BadRequestException({ code: "INVALID_STUDENT_REFERENCE" });
    const parsed = z.object({ lifecycleStatus: z.enum(["ACTIVE", "ARCHIVED", "GRADUATED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT_STATUS" });
    const before = await this.prisma.withTenant(tenantId, (tx) => tx.student.findFirst({ where: { tenantId, id }, select: { id: true, matricule: true, lifecycleStatus: true } }));
    if (!before) throw new BadRequestException({ code: "STUDENT_NOT_FOUND" });
    const changed = await this.prisma.withTenant(tenantId, (tx) => tx.student.updateMany({ where: { tenantId, id }, data: { lifecycleStatus: parsed.data.lifecycleStatus } }));
    if (!changed.count) throw new BadRequestException({ code: "STUDENT_NOT_FOUND" });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "STUDENT_LIFECYCLE_STATUS_CHANGED", targetType: "Student", targetId: id, metadata: { tenantId, matricule: before.matricule, fromStatus: before.lifecycleStatus, status: parsed.data.lifecycleStatus } } });
    return { data: { id, lifecycleStatus: parsed.data.lifecycleStatus } };
  }

  @Post("institutions/:id/admin-invites")
  async inviteSchoolAdministrator(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ fullName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(254) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SCHOOL_ADMIN_INVITE" });
    const email = parsed.data.email.toLowerCase();
    const tenant = await this.prisma.tenant.findUnique({ where: { id }, select: { id: true, slug: true, name: true, status: true } });
    if (!tenant || tenant.status === "ARCHIVED") throw new BadRequestException({ code: "INSTITUTION_NOT_AVAILABLE" });
    const existingMember = await this.prisma.withTenant(tenant.id, (tx) => tx.tenantMember.findUnique({ where: { tenantId_normalizedEmail: { tenantId: tenant.id, normalizedEmail: email } }, select: { id: true } }));
    if (existingMember) throw new ConflictException({ code: "SCHOOL_ACCOUNT_EXISTS", message: "This email already has an account at the institution." });
    await this.prisma.platformSchoolAdminInvite.updateMany({ where: { tenantId: tenant.id, email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    const token = randomBytes(32).toString("base64url");
    const invite = await this.prisma.platformSchoolAdminInvite.create({ data: { tenantId: tenant.id, email, fullName: parsed.data.fullName, tokenHash: createHash("sha256").update(token).digest("hex"), invitedById: actor.id, expiresAt: new Date(Date.now() + 7 * 86400_000) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SCHOOL_ADMIN_INVITED", targetType: "Tenant", targetId: tenant.id, metadata: { inviteId: invite.id, email, expiresAt: invite.expiresAt } } });
    return { data: { id: invite.id, tenantSlug: tenant.slug, institutionName: tenant.name, email, expiresAt: invite.expiresAt }, token };
  }

  @Get("offer-requests")
  async offerRequests(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 10, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = offerStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ institutionName: { contains: query, mode: "insensitive" as const } }, { contactName: { contains: query, mode: "insensitive" as const } }, { email: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.introductoryOfferRequest.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.introductoryOfferRequest.count({ where }),
    ]);
    return { data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Patch("offer-requests/:id")
  async updateOffer(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: offerStatus.optional(), assignedToEmail: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).nullable().optional(), internalNotes: z.string().trim().max(1000).nullable().optional() }).refine((value) => value.status !== undefined || value.assignedToEmail !== undefined || value.internalNotes !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OFFER_STATUS" });
    if (parsed.data.assignedToEmail) {
      const owner = await this.prisma.platformIdentity.findUnique({ where: { email: parsed.data.assignedToEmail }, select: { active: true, role: true } });
      if (!owner?.active || !["SUPER_ADMIN", "COMMERCIAL_SUPPORT"].includes(owner.role)) throw new BadRequestException({ code: "INVALID_COMMERCIAL_OWNER", message: "Assign this enquiry to an active commercial or super administrator." });
    }
    const offer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.introductoryOfferRequest.update({ where: { id }, data: { ...(parsed.data.status ? { status: parsed.data.status } : {}), ...(parsed.data.assignedToEmail !== undefined ? { assignedToEmail: parsed.data.assignedToEmail } : {}), ...(parsed.data.internalNotes !== undefined ? { internalNotes: parsed.data.internalNotes } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "OFFER_QUALIFICATION_UPDATED", targetType: "IntroductoryOfferRequest", targetId: id, metadata: { status: updated.status, assignedToEmail: updated.assignedToEmail, notesUpdated: parsed.data.internalNotes !== undefined, institutionName: updated.institutionName } } });
      return updated;
    });
    return { data: offer };
  }

  @Patch("institutions/:id")
  async updateInstitution(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ status: tenantStatus, verified: z.boolean(), listedPublicly: z.boolean(), reason: z.string().trim().max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_INSTITUTION_UPDATE" });
    if (["SUSPENDED", "ARCHIVED"].includes(parsed.data.status) && !parsed.data.reason) throw new BadRequestException({ code: "REASON_REQUIRED", message: "A reason is required to suspend or archive an institution." });
    if (parsed.data.status === "ACTIVE" && !parsed.data.verified) throw new BadRequestException({ code: "VERIFICATION_REQUIRED", message: "Verify the institution before activating it." });
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const existing = await tx.tenant.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
      if (!existing) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
      const tenant = await tx.tenant.update({ where: { id }, data: { status: parsed.data.status, listedPublicly: parsed.data.listedPublicly, verifiedAt: parsed.data.verified ? new Date() : null, verifiedById: parsed.data.verified ? actor.id : null, verificationNote: parsed.data.reason ?? null } });
      if (parsed.data.status === "ACTIVE") {
        const priorCoverage = await tx.platformSubscription.findFirst({ where: { tenantId: id }, select: { id: true } });
        if (!priorCoverage) { const startsAt = new Date(); await tx.platformSubscription.create({ data: { tenantId: id, planName: "Activation trial", amount: 0, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 86400_000), status: "TRIAL", createdById: actor.id } }); }
      }
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_CONTROL_UPDATED", targetType: "Tenant", targetId: id, metadata: { fromStatus: existing.status, status: tenant.status, verified: Boolean(tenant.verifiedAt), listedPublicly: tenant.listedPublicly, reason: parsed.data.reason ?? null } } });
      return tenant;
    });
    return { data: { id: result.id, name: result.name, code: result.code, slug: result.slug, town: result.town, region: result.region, status: result.status, listedPublicly: result.listedPublicly, verifiedAt: result.verifiedAt, createdAt: result.createdAt } };
  }

  @Get("operators")
  async operators(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string) {
    this.allow(request, ["SUPER_ADMIN"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 100);
    const [identities, total] = await Promise.all([
      this.prisma.platformIdentity.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, avatarUrl: true, createdAt: true } }),
      this.prisma.platformIdentity.count(),
    ]);
    return { data: identities, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Post("operators")
  async createOperator(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ email: z.string().trim().email().max(254), fullName: z.string().trim().min(2).max(160), password: z.string().min(8).max(200), role: z.enum(["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR" });
    const email = parsed.data.email.trim().toLowerCase();
    if (await this.prisma.platformIdentity.findUnique({ where: { email }, select: { id: true } })) throw new ConflictException({ code: "OPERATOR_EXISTS" });
    const passwordHash = await argon2.hash(parsed.data.password, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    try {
      const identity = await this.prisma.$transaction(async (tx) => {
        const created = await tx.platformIdentity.create({ data: { email, fullName: parsed.data.fullName, role: parsed.data.role, passwordHash, mfaRequired: false }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } });
        await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_OPERATOR_CREATED", targetType: "PlatformIdentity", targetId: created.id, metadata: { email, role: created.role } } });
        return created;
      });
      return { data: identity };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new ConflictException({ code: "OPERATOR_EXISTS" });
      throw error;
    }
  }

  @Patch("operators/:id")
  async updateOperator(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ active: z.boolean() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR_UPDATE" });
    if (actor.id === id && parsed.data.active === false) throw new ConflictException({ code: "CANNOT_CHANGE_OWN_ACCESS" });
    const target = await this.prisma.platformIdentity.findUnique({ where: { id }, select: { id: true, email: true, role: true } });
    if (!target) throw new BadRequestException({ code: "OPERATOR_NOT_FOUND" });
    if (parsed.data.active === false && target.role === "SUPER_ADMIN") {
      const activeAdmins = await this.prisma.platformIdentity.count({ where: { role: "SUPER_ADMIN", active: true } });
      if (activeAdmins <= 1) throw new ConflictException({ code: "LAST_SUPER_ADMIN", message: "Keep at least one active super administrator." });
    }
    const changed = await this.prisma.$transaction(async (tx) => {
      const identity = await tx.platformIdentity.update({ where: { id }, data: { active: parsed.data.active }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } });
      if (parsed.data.active === false) await tx.platformAuthSession.updateMany({ where: { identityId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_OPERATOR_ACCESS_CHANGED", targetType: "PlatformIdentity", targetId: id, metadata: { role: target.role, active: identity.active } } });
      return identity;
    });
    return { data: changed };
  }

  @Get("quotes")
  async quotes(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return { data: await this.prisma.platformQuote.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) };
  }

  @Post("quotes")
  async createQuote(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ offerRequestId: z.string().uuid().optional(), tenantId: z.string().uuid().optional(), institutionName: z.string().trim().min(2).max(160), contactName: z.string().trim().min(2).max(120), email: z.string().email().max(254), studentCountBand: z.string().min(1).max(24), amount: z.coerce.number().positive().max(9999999999), validUntil: z.string().datetime(), notes: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_QUOTE" });
    if (parsed.data.offerRequestId && !await this.prisma.introductoryOfferRequest.findUnique({ where: { id: parsed.data.offerRequestId }, select: { id: true } })) throw new BadRequestException({ code: "OFFER_REQUEST_NOT_FOUND" });
    if (parsed.data.tenantId && !await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const quote = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformQuote.create({ data: { institutionName: parsed.data.institutionName, contactName: parsed.data.contactName, email: parsed.data.email, studentCountBand: parsed.data.studentCountBand, amount: parsed.data.amount, validUntil: new Date(parsed.data.validUntil), createdById: actor.id, status: "DRAFT", ...(parsed.data.offerRequestId ? { offerRequestId: parsed.data.offerRequestId } : {}), ...(parsed.data.tenantId ? { tenantId: parsed.data.tenantId } : {}), ...(parsed.data.notes ? { notes: parsed.data.notes } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "COMMERCIAL_QUOTE_CREATED", targetType: "PlatformQuote", targetId: item.id, metadata: { institutionName: item.institutionName, amount: String(item.amount), currency: item.currency } } });
      return item;
    });
    return { data: quote };
  }

  @Patch("quotes/:id")
  async updateQuote(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: quoteStatus }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_QUOTE_STATUS" });
    const existing = await this.prisma.platformQuote.findUnique({ where: { id }, select: { createdById: true, status: true } });
    if (!existing) throw new BadRequestException({ code: "QUOTE_NOT_FOUND" });
    if (["SENT", "ACCEPTED"].includes(parsed.data.status)) {
      if (actor.role === "COMMERCIAL_SUPPORT" || existing.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different super administrator or finance approver must approve quote handoff." });
    }
    if (actor.role === "FINANCE_APPROVER" && !["SENT", "ACCEPTED", "DECLINED"].includes(parsed.data.status)) throw new ForbiddenException({ code: "PLATFORM_ROLE_REQUIRED" });
    const result = await this.prisma.platformQuote.update({ where: { id }, data: { status: parsed.data.status, ...(["SENT", "ACCEPTED"].includes(parsed.data.status) ? { reviewedById: actor.id, reviewedAt: new Date() } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "COMMERCIAL_QUOTE_STATUS_CHANGED", targetType: "PlatformQuote", targetId: id, metadata: { status: result.status } } });
    return { data: result };
  }

  @Get("subscriptions")
  async subscriptions(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const data = await this.prisma.platformSubscription.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true } });
    const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  @Get("agreements")
  async institutionAgreements(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const data = await this.prisma.platformAgreementDocument.findMany({ where: tenantId ? { tenantId } : {}, orderBy: [{ createdAt: "desc" }], take: 200 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true } }); const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  @Post("agreements")
  async generateInstitutionAgreement(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), title: z.string().trim().min(4).max(180), planName: z.string().trim().min(2).max(100), amount: z.number().nonnegative().max(9999999999), currency: z.string().trim().length(3).transform((value) => value.toUpperCase()), scope: z.string().trim().min(10).max(3000), paymentTerms: z.string().trim().min(5).max(1000), validFrom: z.string().datetime({ offset: true }), validUntil: z.string().datetime({ offset: true }) }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.validUntil ?? 0) <= new Date(parsed.data?.validFrom ?? 0)) throw new BadRequestException({ code: "INVALID_INSTITUTION_AGREEMENT" });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true, name: true, code: true, status: true } });
    if (!tenant || tenant.status === "ARCHIVED") throw new BadRequestException({ code: "INSTITUTION_NOT_AVAILABLE" });
    const terms = { planName: parsed.data.planName, amount: parsed.data.amount, currency: parsed.data.currency, scope: parsed.data.scope, paymentTerms: parsed.data.paymentTerms, institution: tenant.name, institutionCode: tenant.code };
    const latest = await this.prisma.platformAgreementDocument.findFirst({ where: { tenantId: tenant.id }, orderBy: { version: "desc" }, select: { version: true } }); const version = (latest?.version ?? 0) + 1;
    const lines = [`${parsed.data.title} · Version ${version}`, `Institution: ${tenant.name} (${tenant.code})`, `Plan: ${terms.planName}`, `Price: ${terms.amount.toLocaleString()} ${terms.currency}`, `Valid: ${new Date(parsed.data.validFrom).toISOString().slice(0, 10)} to ${new Date(parsed.data.validUntil).toISOString().slice(0, 10)}`, "Scope:", ...parsed.data.scope.match(/.{1,95}(?:\s|$)/g) ?? [parsed.data.scope], "Payment terms:", ...parsed.data.paymentTerms.match(/.{1,95}(?:\s|$)/g) ?? [parsed.data.paymentTerms], "Acceptance must be recorded by an authorized institution administrator."];
    const asset = await this.storage.uploadPrivate({ tenantId: tenant.id, purpose: "contract", mimeType: "application/pdf", resourceType: "raw", originalName: `agreement-v${version}.pdf`, buffer: createAgreementPdf(lines) });
    const data = await this.prisma.platformAgreementDocument.create({ data: { tenantId: tenant.id, assetId: asset.id, version, title: parsed.data.title, terms: terms as Prisma.InputJsonObject, validFrom: new Date(parsed.data.validFrom), validUntil: new Date(parsed.data.validUntil), createdById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_AGREEMENT_GENERATED", targetType: "PlatformAgreementDocument", targetId: data.id, metadata: { tenantId: tenant.id, version, assetId: asset.id } } });
    return { data: { ...data, tenant } };
  }

  @Patch("agreements/:id")
  async issueInstitutionAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]); const parsed = z.object({ status: z.literal("ISSUED") }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_AGREEMENT_ACTION" });
    const changed = await this.prisma.platformAgreementDocument.updateMany({ where: { id, status: "DRAFT" }, data: { status: "ISSUED" } });
    if (!changed.count) throw new ConflictException({ code: "AGREEMENT_NOT_DRAFT" });
    const data = await this.prisma.platformAgreementDocument.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_AGREEMENT_ISSUED", targetType: "PlatformAgreementDocument", targetId: id, metadata: { tenantId: data.tenantId, version: data.version } } });
    return { data };
  }

  @Post("agreements/:id/download")
  async downloadInstitutionAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Query("tenantId") tenantId?: string) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const agreement = await this.prisma.platformAgreementDocument.findFirst({ where: { id, ...(tenantId ? { tenantId } : {}), status: { in: ["ISSUED", "ACCEPTED"] } }, select: { tenantId: true, assetId: true } });
    if (!agreement) throw new BadRequestException({ code: "AGREEMENT_NOT_AVAILABLE" }); const grant = await this.storage.issueDownloadGrant(agreement.tenantId, agreement.assetId, 300); if (!grant) throw new BadRequestException({ code: "AGREEMENT_FILE_NOT_AVAILABLE" });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_AGREEMENT_DOWNLOAD_GRANTED", targetType: "PlatformAgreementDocument", targetId: id, metadata: { tenantId: agreement.tenantId, expiresAt: grant.expiresAt } } }); return { data: grant };
  }

  @Post("subscriptions")
  async createSubscription(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), priceVersionId: z.string().uuid(), planName: z.string().trim().min(2).max(100), amount: z.coerce.number().nonnegative().max(9999999999), startsAt: z.string().datetime(), endsAt: z.string().datetime(), status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]) }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.endsAt ?? 0) <= new Date(parsed.data?.startsAt ?? 0)) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION" });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true } });
    if (!tenant) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const price = await this.prisma.platformPriceVersion.findUnique({ where: { id: parsed.data.priceVersionId }, select: { planName: true, amount: true, status: true } });
    if (!price || price.status !== "APPROVED" || price.planName !== parsed.data.planName || Number(price.amount) !== parsed.data.amount) throw new BadRequestException({ code: "PRICE_VERSION_INVALID", message: "Choose an approved price version matching the plan and amount." });
    const startsAt = new Date(parsed.data.startsAt); const endsAt = new Date(parsed.data.endsAt);
    const data = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${parsed.data.tenantId}::uuid FOR UPDATE`;
      const overlapping = await tx.platformSubscription.findFirst({ where: { tenantId: parsed.data.tenantId, status: { in: ["TRIAL", "ACTIVE"] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, select: { id: true } });
      if (overlapping) throw new ConflictException({ code: "SUBSCRIPTION_COVERAGE_OVERLAP", message: "This institution already has trial or paid coverage during those dates." });
      return tx.platformSubscription.create({ data: { tenantId: parsed.data.tenantId, priceVersionId: parsed.data.priceVersionId, planName: parsed.data.planName, amount: parsed.data.amount, startsAt, endsAt, status: parsed.data.status, createdById: actor.id } });
    }, { isolationLevel: "Serializable" });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SUBSCRIPTION_CREATED", targetType: "PlatformSubscription", targetId: data.id, metadata: { tenantId: data.tenantId, status: data.status, amount: String(data.amount) } } });
    return { data };
  }

  @Patch("subscriptions/:id")
  async updateSubscription(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]), expectedVersion: z.number().int().positive() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION_UPDATE" });
    const current = await this.prisma.platformSubscription.findUnique({ where: { id }, select: { tenantId: true, startsAt: true, endsAt: true } });
    if (!current) throw new ConflictException({ code: "SUBSCRIPTION_VERSION_CONFLICT" });
    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tenant" WHERE "id" = ${current.tenantId}::uuid FOR UPDATE`;
      if (parsed.data.status === "TRIAL") { const overlapping = await tx.platformSubscription.findFirst({ where: { tenantId: current.tenantId, id: { not: id }, status: { in: ["TRIAL", "ACTIVE"] }, startsAt: { lt: current.endsAt }, endsAt: { gt: current.startsAt } }, select: { id: true } }); if (overlapping) throw new ConflictException({ code: "SUBSCRIPTION_COVERAGE_OVERLAP" }); }
      return tx.platformSubscription.updateMany({ where: { id, version: parsed.data.expectedVersion }, data: { status: parsed.data.status, version: { increment: 1 } } });
    }, { isolationLevel: "Serializable" });
    if (!changed.count) throw new ConflictException({ code: "SUBSCRIPTION_VERSION_CONFLICT" });
    const result = await this.prisma.platformSubscription.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SUBSCRIPTION_STATUS_CHANGED", targetType: "PlatformSubscription", targetId: id, metadata: { status: result.status, version: result.version } } });
    return { data: result };
  }

  @Get("pricing")
  async pricing(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return { data: await this.prisma.platformPriceVersion.findMany({ orderBy: [{ planName: "asc" }, { version: "desc" }], take: 200 }) };
  }

  @Post("pricing")
  async proposePrice(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ planName: z.string().trim().min(2).max(100), amount: z.coerce.number().nonnegative().max(9999999999), effectiveAt: z.string().datetime(), notes: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PRICE_VERSION" });
    const last = await this.prisma.platformPriceVersion.findFirst({ where: { planName: parsed.data.planName }, orderBy: { version: "desc" }, select: { version: true } });
    const price = await this.prisma.platformPriceVersion.create({ data: { planName: parsed.data.planName, amount: parsed.data.amount, effectiveAt: new Date(parsed.data.effectiveAt), version: (last?.version ?? 0) + 1, createdById: actor.id, ...(parsed.data.notes ? { notes: parsed.data.notes } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "PRICE_VERSION_PROPOSED", targetType: "PlatformPriceVersion", targetId: price.id, metadata: { planName: price.planName, version: price.version, amount: String(price.amount) } } });
    return { data: price };
  }

  @Patch("pricing/:id")
  async reviewPrice(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PRICE_REVIEW" });
    const price = await this.prisma.platformPriceVersion.findUnique({ where: { id }, select: { status: true, createdById: true, planName: true } });
    if (!price || price.status !== "DRAFT") throw new ConflictException({ code: "PRICE_NOT_PENDING" });
    if (price.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different operator must approve a price version." });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformPriceVersion.updateMany({ where: { id, status: "DRAFT" }, data: { status: parsed.data.status, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "PRICE_NOT_PENDING" });
      const reviewed = await tx.platformPriceVersion.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PRICE_VERSION_${parsed.data.status}`, targetType: "PlatformPriceVersion", targetId: id, metadata: { planName: price.planName, status: reviewed.status } } });
      return reviewed;
    });
    return { data: result };
  }

  @Get("refunds")
  async refunds(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER", "COMMERCIAL_SUPPORT"]);
    const data = await this.prisma.platformRefundApproval.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const payments = await this.prisma.platformPaymentApproval.findMany({ where: { id: { in: data.map((item) => item.paymentId) } }, select: { id: true, reference: true, tenantId: true } });
    const paymentById = new Map(payments.map((item) => [item.id, item]));
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: payments.map((item) => item.tenantId) } }, select: { id: true, name: true } });
    const tenantById = new Map(tenants.map((item) => [item.id, item.name]));
    return { data: data.map((item) => ({ ...item, paymentReference: paymentById.get(item.paymentId)?.reference ?? "Unknown", tenantName: tenantById.get(item.tenantId) ?? "Unknown institution" })) };
  }

  @Post("refunds")
  async requestRefund(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ paymentId: z.string().uuid(), amount: z.coerce.number().positive().max(9999999999), reason: z.string().trim().min(10).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REFUND_REQUEST" });
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PlatformPaymentApproval" WHERE "id" = ${parsed.data.paymentId}::uuid FOR UPDATE`;
      const payment = await tx.platformPaymentApproval.findUnique({ where: { id: parsed.data.paymentId }, select: { tenantId: true, amount: true, currency: true, status: true } });
      if (!payment || payment.status !== "APPROVED") throw new BadRequestException({ code: "PAYMENT_NOT_REFUNDABLE" });
      const prior = await tx.platformRefundApproval.aggregate({ where: { paymentId: parsed.data.paymentId, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
      if (Number(prior._sum.amount ?? 0) + parsed.data.amount > Number(payment.amount)) throw new BadRequestException({ code: "REFUND_OVER_PAYMENT" });
      const refund = await tx.platformRefundApproval.create({ data: { paymentId: parsed.data.paymentId, tenantId: payment.tenantId, amount: parsed.data.amount, currency: payment.currency, reason: parsed.data.reason, createdById: actor.id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "REFUND_REQUESTED", targetType: "PlatformRefundApproval", targetId: refund.id, metadata: { paymentId: refund.paymentId, amount: String(refund.amount), reason: refund.reason } } });
      return refund;
    });
    return { data: result };
  }

  @Patch("refunds/:id")
  async reviewRefund(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REFUND_REVIEW" });
    const result = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformRefundApproval.findUnique({ where: { id }, select: { status: true, createdById: true } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "REFUND_NOT_PENDING" });
      if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES" });
      const update = await tx.platformRefundApproval.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!update.count) throw new ConflictException({ code: "REFUND_NOT_PENDING" });
      const reviewed = await tx.platformRefundApproval.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `REFUND_${parsed.data.status}`, targetType: "PlatformRefundApproval", targetId: id, metadata: { reviewNote: parsed.data.reviewNote, externalPayoutRequired: parsed.data.status === "APPROVED" } } });
      return reviewed;
    });
    return { data: { ...result, payoutInstruction: result.status === "APPROVED" ? "Approved for external refund processing; no funds were moved by this app." : null } };
  }

  @Get("payments")
  async payments(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const data = await this.prisma.platformPaymentApproval.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true } });
    const names = new Map(tenants.map((item) => [item.id, item.name]));
    return { data: data.map((item) => ({ ...item, tenantName: names.get(item.tenantId) ?? "Unknown institution" })) };
  }

  @Post("payments")
  async recordPayment(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ subscriptionId: z.string().uuid(), amount: z.coerce.number().positive().max(9999999999), reference: z.string().trim().min(2).max(120), receivedAt: z.string().datetime(), evidenceNote: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT_EVIDENCE" });
    const subscription = await this.prisma.platformSubscription.findUnique({ where: { id: parsed.data.subscriptionId }, select: { id: true, tenantId: true, amount: true, currency: true } });
    if (!subscription) throw new BadRequestException({ code: "PAYMENT_SUBSCRIPTION_MISMATCH", message: "Choose an existing institution subscription." });
    let data;
    try {
      data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformSubscription" WHERE "id" = ${subscription.id}::uuid FOR UPDATE`;
        const submitted = await tx.platformPaymentApproval.aggregate({ where: { subscriptionId: subscription.id, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
        if (Number(submitted._sum.amount ?? 0) + parsed.data.amount > Number(subscription.amount)) throw new ConflictException({ code: "PAYMENT_EXCEEDS_SUBSCRIPTION", message: "This payment evidence would exceed the subscription amount. Review existing partial payments first." });
        const duplicate = await tx.platformPaymentApproval.findUnique({ where: { tenantId_reference: { tenantId: subscription.tenantId, reference: parsed.data.reference } }, select: { id: true } });
        if (duplicate) throw new ConflictException({ code: "PAYMENT_REFERENCE_ALREADY_RECORDED", message: "That external payment reference is already recorded for this institution." });
        const payment = await tx.platformPaymentApproval.create({ data: { subscriptionId: parsed.data.subscriptionId, amount: parsed.data.amount, reference: parsed.data.reference, receivedAt: new Date(parsed.data.receivedAt), tenantId: subscription.tenantId, currency: subscription.currency, createdById: actor.id, ...(parsed.data.evidenceNote ? { evidenceNote: parsed.data.evidenceNote } : {}) } });
        await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PAYMENT_EVIDENCE_SUBMITTED", targetType: "PlatformPaymentApproval", targetId: payment.id, metadata: { subscriptionId: payment.subscriptionId, amount: String(payment.amount), reference: payment.reference } } });
        return payment;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "PAYMENT_EVIDENCE_CONFLICT", message: "The payment reference or remaining balance changed. Refresh the subscription and try again." });
      throw error;
    }
    return { data };
  }

  @Patch("payments/:id")
  async reviewPayment(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED", "REVERSED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT_REVIEW" });
    const existing = await this.prisma.platformPaymentApproval.findUnique({ where: { id }, select: { status: true, createdById: true, subscriptionId: true } });
    if (!existing) throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
    if (existing.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "The person who submitted evidence cannot approve it." });
    if (parsed.data.status === "REVERSED") {
      if (existing.status !== "APPROVED") throw new ConflictException({ code: "APPROVED_PAYMENT_REQUIRED" });
      const result = await this.prisma.$transaction(async (tx) => {
        const changed = await tx.platformPaymentApproval.updateMany({ where: { id, status: "APPROVED" }, data: { status: "REVERSED", reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
        if (!changed.count) throw new ConflictException({ code: "APPROVED_PAYMENT_REQUIRED" });
        const [subscription, approved] = await Promise.all([
          tx.platformSubscription.findUniqueOrThrow({ where: { id: existing.subscriptionId }, select: { amount: true } }),
          tx.platformPaymentApproval.aggregate({ where: { subscriptionId: existing.subscriptionId, status: "APPROVED" }, _sum: { amount: true } }),
        ]);
        if (Number(approved._sum.amount ?? 0) < Number(subscription.amount)) await tx.platformSubscription.update({ where: { id: existing.subscriptionId }, data: { status: "PAST_DUE", version: { increment: 1 } } });
        await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PAYMENT_REVERSED", targetType: "PlatformPaymentApproval", targetId: id, metadata: { reviewNote: parsed.data.reviewNote } } });
        return tx.platformPaymentApproval.findUniqueOrThrow({ where: { id } });
      });
      return { data: result };
    }
    if (existing.status !== "PENDING") throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformPaymentApproval.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
      if (parsed.data.status === "APPROVED") {
        const [subscription, approved] = await Promise.all([
          tx.platformSubscription.findUniqueOrThrow({ where: { id: existing.subscriptionId }, select: { amount: true } }),
          tx.platformPaymentApproval.aggregate({ where: { subscriptionId: existing.subscriptionId, status: "APPROVED" }, _sum: { amount: true } }),
        ]);
        if (Number(approved._sum.amount ?? 0) >= Number(subscription.amount)) await tx.platformSubscription.update({ where: { id: existing.subscriptionId }, data: { status: "ACTIVE", version: { increment: 1 } } });
      }
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PAYMENT_${parsed.data.status}`, targetType: "PlatformPaymentApproval", targetId: id, metadata: { reviewNote: parsed.data.reviewNote } } });
      return tx.platformPaymentApproval.findUniqueOrThrow({ where: { id } });
    });
    return { data: result };
  }

  @Get("support-grants")
  async supportGrants(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    await this.prisma.platformSupportGrant.updateMany({ where: { status: "APPROVED", expiresAt: { lte: new Date() } }, data: { status: "EXPIRED" } });
    const data = await this.prisma.platformSupportGrant.findMany({ orderBy: { requestedAt: "desc" }, take: 100 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, name: true, code: true, status: true } });
    const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  @Post("support-grants")
  async requestSupport(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), reason: z.string().trim().min(10).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUPPORT_REQUEST" });
    if (!await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const data = await this.prisma.platformSupportGrant.create({ data: { ...parsed.data, requestedById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SUPPORT_ACCESS_REQUESTED", targetType: "PlatformSupportGrant", targetId: data.id, metadata: { tenantId: data.tenantId, reason: data.reason } } });
    return { data };
  }

  @Patch("support-grants/:id")
  async decideSupport(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ action: z.enum(["APPROVE", "REJECT", "REVOKE"]), reason: z.string().trim().min(3).max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUPPORT_DECISION" });
    const current = await this.prisma.platformSupportGrant.findUnique({ where: { id } });
    if (!current) throw new BadRequestException({ code: "SUPPORT_REQUEST_NOT_FOUND" });
    if ((parsed.data.action === "APPROVE" || parsed.data.action === "REJECT") && current.status !== "PENDING") throw new ConflictException({ code: "SUPPORT_REQUEST_NOT_PENDING" });
    if (parsed.data.action === "REVOKE" && current.status !== "APPROVED") throw new ConflictException({ code: "SUPPORT_GRANT_NOT_ACTIVE" });
    if (parsed.data.action === "APPROVE" && current.requestedById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "Support access must be approved by a different operator." });
    const data = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.platformSupportGrant.updateMany({ where: { id, status: current.status }, data: parsed.data.action === "APPROVE" ? { status: "APPROVED", approvedById: actor.id, approvedAt: new Date(), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } : parsed.data.action === "REJECT" ? { status: "REJECTED", approvedById: actor.id, approvedAt: new Date() } : { status: "REVOKED", revokedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: parsed.data.action === "REVOKE" ? "SUPPORT_GRANT_NOT_ACTIVE" : "SUPPORT_REQUEST_NOT_PENDING" });
      const updated = await tx.platformSupportGrant.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `SUPPORT_ACCESS_${parsed.data.action}`, targetType: "PlatformSupportGrant", targetId: id, metadata: { tenantId: current.tenantId, reason: parsed.data.reason ?? null, expiresAt: updated.expiresAt } } });
      return updated;
    });
    return { data };
  }

  @Get("support-grants/:id/metadata")
  async supportMetadata(@Req() request: PlatformRequest, @Param("id") id: string) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const grant = await this.prisma.platformSupportGrant.findFirst({ where: { id, status: "APPROVED", expiresAt: { gt: new Date() }, revokedAt: null, requestedById: actor.id }, select: { tenantId: true } });
    if (!grant) throw new ForbiddenException({ code: "SUPPORT_GRANT_INACTIVE" });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: grant.tenantId }, select: { id: true, name: true, code: true, slug: true, town: true, region: true, status: true, createdAt: true, updatedAt: true } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SUPPORT_METADATA_VIEWED", targetType: "Tenant", targetId: grant.tenantId, metadata: { grantId: id, readOnly: true } } });
    return { data: tenant, access: "read-only institution metadata" };
  }

  @Get("service-requests")
  async serviceRequests(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("status") statusInput?: string, @Query("query") queryInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const statuses = z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]).safeParse(statusInput);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const tenants = await this.prisma.tenant.findMany({ select: { id: true, name: true, code: true, status: true } });
    const results: { id: string; tenantId: string; tenant: { id: string; name: string; code: string; status: string }; title: string; description: string | null; status: string; createdAt: Date; updatedAt: Date }[] = [];
    for (let offset = 0; offset < tenants.length; offset += 10) {
      const group = await Promise.all(tenants.slice(offset, offset + 10).map(async (tenant) => {
        const data = await this.prisma.withTenant(tenant.id, (tx) => tx.schoolRequest.findMany({ where: { tenantId: tenant.id, ...(statuses.success ? { status: statuses.data } : {}), ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" } }, { description: { contains: query, mode: "insensitive" } }] } : {}) }, orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }], take: 200 }));
        return data.map((item) => ({ id: item.id, tenantId: item.tenantId, tenant, title: item.title, description: item.description, status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt }));
      }));
      results.push(...group.flat());
    }
    const sorted = results.sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime()).slice(0, 200);
    return { data: sorted.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: sorted.length, totalPages: Math.max(1, Math.ceil(sorted.length / pageSize)) };
  }

  @Patch("service-requests/:tenantId/:id")
  async updateServiceRequest(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SERVICE_REQUEST_STATUS" });
    const current = await this.prisma.withTenant(tenantId, (tx) => tx.schoolRequest.findFirst({ where: { id, tenantId }, select: { id: true, tenantId: true, title: true, status: true } }));
    if (!current) throw new BadRequestException({ code: "SERVICE_REQUEST_NOT_FOUND" });
    const updated = await this.prisma.withTenant(tenantId, (tx) => tx.schoolRequest.update({ where: { tenantId_id: { tenantId, id } }, data: { status: parsed.data.status } }));
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SCHOOL_SERVICE_REQUEST_STATUS_CHANGED", targetType: "SchoolRequest", targetId: id, metadata: { tenantId: current.tenantId, title: current.title, fromStatus: current.status, status: updated.status } } });
    return { data: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } };
  }

  @Get("onboarding-tracks")
  async onboardingTracks(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const tenants = await this.prisma.tenant.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, code: true, name: true, status: true, platformOnboardingTrack: true }, take: 500 });
    return { data: tenants };
  }

  @Patch("onboarding-tracks/:tenantId")
  async updateOnboardingTrack(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ migrationStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "BLOCKED", "COMPLETED"]).optional(), migrationTargetAt: z.string().datetime({ offset: true }).nullable().optional(), trainingStatus: z.enum(["NOT_SCHEDULED", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "BLOCKED"]).optional(), trainingTargetAt: z.string().datetime({ offset: true }).nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() }).refine((value) => Object.values(value).some((entry) => entry !== undefined)).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ONBOARDING_TRACK" });
    if (!await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const current = await this.prisma.platformOnboardingTrack.findUnique({ where: { tenantId } });
    const migrationStatus = parsed.data.migrationStatus ?? current?.migrationStatus ?? "NOT_STARTED"; const trainingStatus = parsed.data.trainingStatus ?? current?.trainingStatus ?? "NOT_SCHEDULED";
    const data = await this.prisma.platformOnboardingTrack.upsert({ where: { tenantId }, create: { tenantId, updatedById: actor.id, migrationStatus, trainingStatus, ...(parsed.data.migrationTargetAt !== undefined ? { migrationTargetAt: parsed.data.migrationTargetAt ? new Date(parsed.data.migrationTargetAt) : null } : {}), ...(parsed.data.trainingTargetAt !== undefined ? { trainingTargetAt: parsed.data.trainingTargetAt ? new Date(parsed.data.trainingTargetAt) : null } : {}), ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}), ...(migrationStatus === "COMPLETED" ? { migrationCompletedAt: new Date() } : {}), ...(trainingStatus === "COMPLETED" ? { trainingCompletedAt: new Date() } : {}) }, update: { updatedById: actor.id, migrationStatus, trainingStatus, ...(parsed.data.migrationTargetAt !== undefined ? { migrationTargetAt: parsed.data.migrationTargetAt ? new Date(parsed.data.migrationTargetAt) : null } : {}), ...(parsed.data.trainingTargetAt !== undefined ? { trainingTargetAt: parsed.data.trainingTargetAt ? new Date(parsed.data.trainingTargetAt) : null } : {}), ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}), ...(parsed.data.migrationStatus !== undefined ? { migrationCompletedAt: migrationStatus === "COMPLETED" ? current?.migrationCompletedAt ?? new Date() : null } : {}), ...(parsed.data.trainingStatus !== undefined ? { trainingCompletedAt: trainingStatus === "COMPLETED" ? current?.trainingCompletedAt ?? new Date() : null } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_ONBOARDING_TRACK_UPDATED", targetType: "PlatformOnboardingTrack", targetId: data.id, metadata: { tenantId, migrationStatus, trainingStatus } } }); return { data };
  }

  @Get("custom-services")
  async customServices(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const data = await this.prisma.platformCustomService.findMany({ where: tenantId ? { tenantId } : {}, orderBy: [{ updatedAt: "desc" }], take: 200 });
    const tenants = await this.prisma.tenant.findMany({ where: { id: { in: data.map((item) => item.tenantId) } }, select: { id: true, code: true, name: true } }); const names = new Map(tenants.map((item) => [item.id, item]));
    return { data: data.map((item) => ({ ...item, tenant: names.get(item.tenantId) ?? null })) };
  }

  @Post("custom-services")
  async createCustomService(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), title: z.string().trim().min(4).max(180), scope: z.string().trim().min(10).max(3000), notes: z.string().trim().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CUSTOM_SERVICE" });
    if (!await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true } })) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const data = await this.prisma.platformCustomService.create({ data: { tenantId: parsed.data.tenantId, title: parsed.data.title, scope: parsed.data.scope, ...(parsed.data.notes ? { notes: parsed.data.notes } : {}), createdById: actor.id, updatedById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "CUSTOM_SERVICE_REQUESTED", targetType: "PlatformCustomService", targetId: data.id, metadata: { tenantId: data.tenantId, title: data.title } } }); return { data };
  }

  @Patch("custom-services/:id")
  async updateCustomService(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: z.enum(["SCOPED", "PROPOSED", "APPROVED", "IN_PROGRESS", "COMPLETED", "DECLINED", "CANCELLED"]), expectedVersion: z.number().int().positive(), amount: z.number().nonnegative().max(9999999999).optional(), targetAt: z.string().datetime({ offset: true }).nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CUSTOM_SERVICE_UPDATE" });
    const current = await this.prisma.platformCustomService.findUnique({ where: { id } });
    if (!current || current.version !== parsed.data.expectedVersion) throw new ConflictException({ code: "CUSTOM_SERVICE_VERSION_CONFLICT" });
    const allowed: Record<string, string[]> = { REQUESTED: ["SCOPED", "DECLINED", "CANCELLED"], SCOPED: ["PROPOSED", "CANCELLED"], PROPOSED: ["APPROVED", "DECLINED"], APPROVED: ["IN_PROGRESS", "CANCELLED"], IN_PROGRESS: ["COMPLETED", "CANCELLED"] };
    if (!allowed[current.status]?.includes(parsed.data.status)) throw new ConflictException({ code: "CUSTOM_SERVICE_TRANSITION_INVALID", message: `Cannot move a ${current.status.toLowerCase()} service to ${parsed.data.status.toLowerCase()}.` });
    if (parsed.data.status === "APPROVED" && current.updatedById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different operator must approve a custom-service proposal." });
    if (parsed.data.status === "PROPOSED" && (parsed.data.amount === undefined || parsed.data.targetAt === undefined || parsed.data.targetAt === null)) throw new BadRequestException({ code: "CUSTOM_SERVICE_PROPOSAL_INCOMPLETE", message: "A proposal needs a price and target date." });
    const changed = await this.prisma.platformCustomService.updateMany({ where: { id, version: parsed.data.expectedVersion }, data: { status: parsed.data.status, ...(parsed.data.amount !== undefined ? { amount: parsed.data.amount } : {}), ...(parsed.data.targetAt !== undefined ? { targetAt: parsed.data.targetAt ? new Date(parsed.data.targetAt) : null } : {}), ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}), updatedById: actor.id, version: { increment: 1 } } });
    if (!changed.count) throw new ConflictException({ code: "CUSTOM_SERVICE_VERSION_CONFLICT" }); const data = await this.prisma.platformCustomService.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: `CUSTOM_SERVICE_${data.status}`, targetType: "PlatformCustomService", targetId: id, metadata: { tenantId: data.tenantId, version: data.version } } }); return { data };
  }

  @Get("partnership-finance")
  async partnershipFinance(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const [agreements, expenses, snapshots] = await Promise.all([
      this.prisma.platformPartnershipAgreement.findMany({ orderBy: [{ version: "desc" }], take: 100 }),
      this.prisma.platformExpense.findMany({ orderBy: [{ spentAt: "desc" }], take: 200 }),
      this.prisma.platformFinanceSnapshot.findMany({ orderBy: [{ periodEnd: "desc" }], take: 100, include: { distributions: { orderBy: { createdAt: "desc" } } } }),
    ]);
    return { data: { agreements, expenses, snapshots } };
  }

  @Post("partnership-finance/agreements")
  async proposePartnershipAgreement(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ partnerOneName: z.string().trim().min(2).max(160), partnerOneShareBps: z.number().int().min(0).max(10000), partnerTwoName: z.string().trim().min(2).max(160), partnerTwoShareBps: z.number().int().min(0).max(10000), termsSummary: z.string().trim().min(20).max(3000), signedCopyReference: z.string().trim().max(500).optional(), effectiveAt: z.string().datetime() }).refine((value) => value.partnerOneShareBps + value.partnerTwoShareBps === 10000).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARTNERSHIP_AGREEMENT", message: "Partner shares must total 100 percent." });
    const last = await this.prisma.platformPartnershipAgreement.findFirst({ orderBy: { version: "desc" }, select: { version: true } });
    const data = await this.prisma.platformPartnershipAgreement.create({ data: { partnerOneName: parsed.data.partnerOneName, partnerOneShareBps: parsed.data.partnerOneShareBps, partnerTwoName: parsed.data.partnerTwoName, partnerTwoShareBps: parsed.data.partnerTwoShareBps, termsSummary: parsed.data.termsSummary, ...(parsed.data.signedCopyReference ? { signedCopyReference: parsed.data.signedCopyReference } : {}), version: (last?.version ?? 0) + 1, effectiveAt: new Date(parsed.data.effectiveAt), createdById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "PARTNERSHIP_AGREEMENT_PROPOSED", targetType: "PlatformPartnershipAgreement", targetId: data.id, metadata: { version: data.version, partnerOneShareBps: data.partnerOneShareBps, partnerTwoShareBps: data.partnerTwoShareBps } } });
    return { data };
  }

  @Patch("partnership-finance/agreements/:id")
  async reviewPartnershipAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARTNERSHIP_REVIEW" });
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformPartnershipAgreement.findUnique({ where: { id } });
      if (!item || item.status !== "DRAFT") throw new ConflictException({ code: "AGREEMENT_NOT_PENDING" });
      if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this agreement." });
      const changed = await tx.platformPartnershipAgreement.updateMany({ where: { id, status: "DRAFT" }, data: { status: parsed.data.status, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "AGREEMENT_NOT_PENDING" });
      const reviewed = await tx.platformPartnershipAgreement.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PARTNERSHIP_AGREEMENT_${reviewed.status}`, targetType: "PlatformPartnershipAgreement", targetId: id, metadata: { version: reviewed.version } } });
      return reviewed;
    });
    return { data };
  }

  @Post("partnership-finance/expenses")
  async submitPlatformExpense(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ category: z.string().trim().min(2).max(100), description: z.string().trim().min(10).max(1000), amount: z.coerce.number().positive().max(999999999999), spentAt: z.string().datetime(), evidenceRef: z.string().trim().max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PLATFORM_EXPENSE" });
    const data = await this.prisma.$transaction(async (tx) => {
      const expense = await tx.platformExpense.create({ data: { category: parsed.data.category, description: parsed.data.description, amount: parsed.data.amount, spentAt: new Date(parsed.data.spentAt), createdById: actor.id, ...(parsed.data.evidenceRef ? { evidenceRef: parsed.data.evidenceRef } : {}) } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_EXPENSE_SUBMITTED", targetType: "PlatformExpense", targetId: expense.id, metadata: { category: expense.category, amount: String(expense.amount) } } });
      return expense;
    });
    return { data };
  }

  @Patch("partnership-finance/expenses/:id")
  async reviewPlatformExpense(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_EXPENSE_REVIEW" });
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformExpense.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "EXPENSE_NOT_PENDING" });
      if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this expense." });
      const updated = await tx.platformExpense.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "EXPENSE_NOT_PENDING" });
      const reviewed = await tx.platformExpense.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PLATFORM_EXPENSE_${reviewed.status}`, targetType: "PlatformExpense", targetId: id, metadata: { amount: String(reviewed.amount), reviewNote: reviewed.reviewNote } } });
      return reviewed;
    });
    return { data };
  }

  @Post("partnership-finance/snapshots")
  async createFinanceSnapshot(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ periodStart: z.string().datetime(), periodEnd: z.string().datetime() }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.periodEnd ?? 0) <= new Date(parsed.data?.periodStart ?? 0)) throw new BadRequestException({ code: "INVALID_FINANCE_PERIOD" });
    const start = new Date(parsed.data.periodStart); const end = new Date(parsed.data.periodEnd);
    const agreement = await this.prisma.platformPartnershipAgreement.findFirst({ where: { status: "APPROVED", effectiveAt: { lte: start } }, orderBy: [{ effectiveAt: "desc" }, { version: "desc" }] });
    if (!agreement) throw new BadRequestException({ code: "APPROVED_PARTNERSHIP_REQUIRED" });
    try {
      const data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformPartnershipAgreement" WHERE "id" = ${agreement.id}::uuid FOR UPDATE`;
        const overlapping = await tx.platformFinanceSnapshot.findFirst({ where: { agreementId: agreement.id, status: { in: ["PENDING", "APPROVED"] }, periodStart: { lt: end }, periodEnd: { gt: start } }, select: { id: true } });
        if (overlapping) throw new ConflictException({ code: "FINANCE_PERIOD_OVERLAPS", message: "A pending or approved snapshot already covers part of this period." });
        const [collected, refunds, expenses] = await Promise.all([
          tx.platformPaymentApproval.aggregate({ where: { status: "APPROVED", receivedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
          tx.platformRefundApproval.aggregate({ where: { status: "APPROVED", reviewedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
          tx.platformExpense.aggregate({ where: { status: "APPROVED", spentAt: { gte: start, lt: end } }, _sum: { amount: true } }),
        ]);
        const collectedAmount = Number(collected._sum.amount ?? 0); const refundAmount = Number(refunds._sum.amount ?? 0); const expenseAmount = Number(expenses._sum.amount ?? 0);
        const distributableAmount = Number((collectedAmount - refundAmount - expenseAmount).toFixed(2));
        const partnerOneAmount = Number((distributableAmount * agreement.partnerOneShareBps / 10000).toFixed(2));
        const partnerTwoAmount = Number((distributableAmount - partnerOneAmount).toFixed(2));
        const snapshot = await tx.platformFinanceSnapshot.create({ data: { agreementId: agreement.id, periodStart: start, periodEnd: end, collectedAmount, refundAmount, expenseAmount, distributableAmount, partnerOneAmount, partnerTwoAmount, createdById: actor.id } });
        await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_FINANCE_SNAPSHOT_CREATED", targetType: "PlatformFinanceSnapshot", targetId: snapshot.id, metadata: { periodStart: start.toISOString(), periodEnd: end.toISOString(), agreementVersion: agreement.version } } });
        return snapshot;
      }, { isolationLevel: "Serializable" });
      return { data };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "FINANCE_SNAPSHOT_CONFLICT", message: "The period is already recorded or another reconciliation was created. Refresh and review it." });
      throw error;
    }
  }

  @Patch("partnership-finance/snapshots/:id")
  async reviewFinanceSnapshot(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SNAPSHOT_REVIEW" });
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformFinanceSnapshot.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "SNAPSHOT_NOT_PENDING" });
      if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must review this snapshot." });
      const changed = await tx.platformFinanceSnapshot.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "SNAPSHOT_NOT_PENDING" });
      const reviewed = await tx.platformFinanceSnapshot.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PLATFORM_FINANCE_SNAPSHOT_${reviewed.status}`, targetType: "PlatformFinanceSnapshot", targetId: id, metadata: { distributableAmount: String(reviewed.distributableAmount) } } });
      return reviewed;
    });
    return { data };
  }

  @Post("partnership-finance/snapshots/:snapshotId/distributions")
  async recordPartnerDistribution(@Req() request: PlatformRequest, @Param("snapshotId") snapshotId: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ partnerName: z.string().trim().min(2).max(160), amount: z.coerce.number().positive().max(99999999999999), reference: z.string().trim().min(2).max(120), distributedAt: z.string().datetime() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_DISTRIBUTION" });
    let data;
    try {
      data = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "PlatformFinanceSnapshot" WHERE "id" = ${snapshotId}::uuid FOR UPDATE`;
        const snapshot = await tx.platformFinanceSnapshot.findUnique({ where: { id: snapshotId }, include: { agreement: true } });
        if (!snapshot || snapshot.status !== "APPROVED") throw new ConflictException({ code: "APPROVED_SNAPSHOT_REQUIRED" });
        const partnerTarget = parsed.data.partnerName === snapshot.agreement.partnerOneName ? Number(snapshot.partnerOneAmount) : parsed.data.partnerName === snapshot.agreement.partnerTwoName ? Number(snapshot.partnerTwoAmount) : null;
        if (partnerTarget === null) throw new BadRequestException({ code: "PARTNER_NOT_IN_AGREEMENT" });
        const prior = await tx.platformDistribution.aggregate({ where: { snapshotId, partnerName: parsed.data.partnerName, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amount: true } });
        if (Number(prior._sum.amount ?? 0) + parsed.data.amount > partnerTarget) throw new ConflictException({ code: "DISTRIBUTION_EXCEEDS_APPROVED_SHARE", message: "Recorded and pending distributions cannot exceed the approved partner share." });
        const distribution = await tx.platformDistribution.create({ data: { snapshotId, partnerName: parsed.data.partnerName, amount: parsed.data.amount, reference: parsed.data.reference, distributedAt: new Date(parsed.data.distributedAt), createdById: actor.id } });
        await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PARTNER_DISTRIBUTION_RECORDED", targetType: "PlatformDistribution", targetId: distribution.id, metadata: { snapshotId, partnerName: distribution.partnerName, amount: String(distribution.amount), reference: distribution.reference } } });
        return distribution;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && ["P2002", "P2034"].includes(String(error.code))) throw new ConflictException({ code: "DISTRIBUTION_CONFLICT", message: "The distribution reference was already recorded or the partner balance changed. Refresh and try again." });
      throw error;
    }
    return { data };
  }

  @Patch("partnership-finance/distributions/:id")
  async reviewPartnerDistribution(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_DISTRIBUTION_REVIEW" });
    const data = await this.prisma.$transaction(async (tx) => {
      const item = await tx.platformDistribution.findUnique({ where: { id } });
      if (!item || item.status !== "PENDING") throw new ConflictException({ code: "DISTRIBUTION_NOT_PENDING" });
      if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "A different finance operator must verify the external distribution record." });
      const changed = await tx.platformDistribution.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!changed.count) throw new ConflictException({ code: "DISTRIBUTION_NOT_PENDING" });
      const reviewed = await tx.platformDistribution.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `PARTNER_DISTRIBUTION_${reviewed.status}`, targetType: "PlatformDistribution", targetId: id, metadata: { amount: String(reviewed.amount), reference: reviewed.reference, reviewNote: reviewed.reviewNote } } });
      return reviewed;
    });
    return { data };
  }

  @Get("activity")
  async activity(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const [items, total] = await Promise.all([
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { actor: { select: { fullName: true, email: true } } } }),
      this.prisma.platformAuditEvent.count(),
    ]);
    return { data: await this.withActivityNames(items), page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Get("health")
  async health(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    await this.prisma.$queryRaw`SELECT 1`;
    return { data: { api: "operational", database: "connected", checkedAt: new Date().toISOString() } };
  }

  @Get("recovery-drills")
  async recoveryDrills(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    return { data: await this.prisma.platformRecoveryDrill.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { recordedBy: { select: { id: true, fullName: true, email: true } } } }) };
  }

  @Post("recovery-drills")
  async recordRecoveryDrill(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const checkSchema = z.object({ databaseIntegrity: z.boolean(), migrations: z.boolean(), tenantIsolation: z.boolean(), authentication: z.boolean(), studentRecords: z.boolean(), resultSnapshots: z.boolean(), privateFiles: z.boolean(), pointInTimeConsistency: z.boolean() });
    const parsed = z.object({ backupReference: z.string().trim().min(4).max(180).regex(/^[a-zA-Z0-9._:-]+$/, "Use a non-secret backup identifier."), backupCapturedAt: z.string().datetime({ offset: true }), restoreStartedAt: z.string().datetime({ offset: true }), restoreCompletedAt: z.string().datetime({ offset: true }), rpoMinutes: z.number().int().min(0).max(10080), checks: checkSchema, findings: z.string().trim().max(2000).optional(), followUp: z.string().trim().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_RECOVERY_DRILL", issues: parsed.error.issues });
    const backupCapturedAt = new Date(parsed.data.backupCapturedAt); const restoreStartedAt = new Date(parsed.data.restoreStartedAt); const restoreCompletedAt = new Date(parsed.data.restoreCompletedAt);
    if (backupCapturedAt > restoreStartedAt || restoreStartedAt >= restoreCompletedAt || restoreCompletedAt > new Date()) throw new BadRequestException({ code: "RECOVERY_DRILL_TIME_ORDER", message: "Record a completed restore: backup capture, restore start, then restore completion." });
    const checks = parsed.data.checks; const rtoSeconds = Math.ceil((restoreCompletedAt.getTime() - restoreStartedAt.getTime()) / 1000);
    const passed = Object.values(checks).every(Boolean) && parsed.data.rpoMinutes <= 24 * 60 && rtoSeconds <= 8 * 60 * 60;
    if (!passed && !parsed.data.findings?.trim()) throw new BadRequestException({ code: "RECOVERY_DRILL_FINDINGS_REQUIRED", message: "Describe failed checks in findings." });
    const data = await this.prisma.$transaction(async (tx) => {
      const drill = await tx.platformRecoveryDrill.create({ data: { environment: "ISOLATED_STAGING", backupReference: parsed.data.backupReference, backupCapturedAt, restoreStartedAt, restoreCompletedAt, rpoMinutes: parsed.data.rpoMinutes, rtoSeconds, status: passed ? "PASSED" : "FAILED", checks, findings: parsed.data.findings?.trim() || null, followUp: parsed.data.followUp?.trim() || null, recordedById: actor.id } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: `RECOVERY_DRILL_${drill.status}`, targetType: "PlatformRecoveryDrill", targetId: drill.id, metadata: { environment: drill.environment, backupReference: drill.backupReference, rpoMinutes: drill.rpoMinutes, rtoSeconds: drill.rtoSeconds, checks } } });
      return drill;
    });
    return { data };
  }
}
