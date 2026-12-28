import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "./prisma.service.js";
import { PlatformJwtGuard, type PlatformRequest } from "./platform-auth.guard.js";
import type { Prisma } from "./generated/prisma/client.js";

const offerStatus = z.enum(["NEW", "CONTACTED", "QUALIFIED", "DECLINED", "CONVERTED"]);
const tenantStatus = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"]);
const quoteStatus = z.enum(["DRAFT", "SENT", "ACCEPTED", "DECLINED", "EXPIRED"]);
const parsePage = (value: string | undefined, fallback: number, max: number) => Math.min(max, Math.max(1, Number.parseInt(value ?? String(fallback), 10) || fallback));
const websiteType = z.enum(["FEATURE", "TESTIMONIAL"]);
const websiteStatus = z.enum(["DRAFT", "PUBLISHED", "HIDDEN"]);

@ApiTags("platform-operations")
@ApiBearerAuth()
@Controller("v1/platform")
@UseGuards(PlatformJwtGuard)
export class PlatformController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private allow(request: PlatformRequest, roles: string[]) {
    if (!request.principal || !roles.includes(request.principal.role)) throw new ForbiddenException({ code: "PLATFORM_ROLE_REQUIRED" });
    return request.principal;
  }

  @Get("website-content")
  async websiteContent(@Req() request: PlatformRequest, @Query("type") typeInput?: string, @Query("status") statusInput?: string, @Query("query") queryInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const type = websiteType.safeParse(typeInput); const status = websiteStatus.safeParse(statusInput); const query = queryInput?.trim().slice(0, 120) ?? "";
    const data = await this.prisma.platformWebsiteContent.findMany({ where: { ...(type.success ? { type: type.data } : {}), ...(status.success ? { status: status.data } : {}), ...(query ? { slug: { contains: query, mode: "insensitive" } } : {}) }, orderBy: [{ type: "asc" }, { position: "asc" }, { slug: "asc" }] });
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
    const parsed = z.object({ expectedVersion: z.number().int().positive(), position: z.number().int().min(0).max(10000).optional(), payload: z.record(z.string(), z.unknown()).optional(), status: websiteStatus.optional() }).refine((value) => value.position !== undefined || value.payload !== undefined || value.status !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_WEBSITE_CONTENT_UPDATE" });
    if (parsed.data.status === "PUBLISHED" && actor.role !== "SUPER_ADMIN") throw new ForbiddenException({ code: "SUPER_ADMIN_PUBLICATION_REQUIRED" });
    const existing = await this.prisma.platformWebsiteContent.findUnique({ where: { id } });
    if (!existing) throw new BadRequestException({ code: "WEBSITE_CONTENT_NOT_FOUND" });
    if (existing.version !== parsed.data.expectedVersion) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT", currentVersion: existing.version });
    if (parsed.data.status === "PUBLISHED") this.validateWebsitePublication(existing.type, existing.slug, parsed.data.payload ?? existing.payload);
    const updated = await this.prisma.platformWebsiteContent.updateMany({ where: { id, version: parsed.data.expectedVersion }, data: { ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}), ...(parsed.data.payload ? { payload: parsed.data.payload as Prisma.InputJsonObject } : {}), ...(parsed.data.status ? { status: parsed.data.status } : {}), version: { increment: 1 }, updatedById: actor.id } });
    if (!updated.count) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT" });
    const data = await this.prisma.platformWebsiteContent.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: `WEBSITE_CONTENT_${data.status}`, targetType: "PlatformWebsiteContent", targetId: id, metadata: { type: data.type, slug: data.slug, version: data.version } } });
    return { data };
  }

  private validateWebsitePublication(type: "FEATURE" | "TESTIMONIAL", slug: string, payload: unknown) {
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
    const required = ["fullName", "role", "institution", "quote", "mediaApprovalRecord", "imageAlt"];
    const mediaPath = z.string().regex(/^\/reference\/[a-zA-Z0-9._/-]+$/).safeParse(value.data.imageUrl);
    if (required.some((key) => !z.string().trim().min(2).safeParse(value.data[key]).success) || value.data.publicationConsent !== true || !localized("quoteTranslation") || !mediaPath.success || mediaPath.data.includes("..")) throw new BadRequestException({ code: "TESTIMONIAL_APPROVAL_REQUIRED", message: "Full attribution, approved English and French copy, a public approved image, its alt text, a consent record, and publication consent are required." });
  }

  @Get("overview")
  async overview(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const [institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, recentActivity] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.tenant.count({ where: { status: "ACTIVE" } }),
      this.prisma.tenant.count({ where: { status: "PENDING" } }),
      this.prisma.introductoryOfferRequest.count({ where: { status: { in: ["NEW", "CONTACTED", "QUALIFIED"] } } }),
      this.prisma.introductoryOfferRequest.count(),
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { actor: { select: { fullName: true, email: true } } } }),
    ]);
    return { data: { institutions, activeInstitutions, pendingInstitutions, openOffers, totalOffers, recentActivity } };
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
    const parsed = z.object({ status: offerStatus }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OFFER_STATUS" });
    const offer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.introductoryOfferRequest.update({ where: { id }, data: { status: parsed.data.status } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "OFFER_STATUS_CHANGED", targetType: "IntroductoryOfferRequest", targetId: id, metadata: { status: parsed.data.status, institutionName: updated.institutionName } } });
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
      const existing = await tx.tenant.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
      if (!existing) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
      const tenant = await tx.tenant.update({ where: { id }, data: { status: parsed.data.status, listedPublicly: parsed.data.listedPublicly, verifiedAt: parsed.data.verified ? new Date() : null, verifiedById: parsed.data.verified ? actor.id : null, verificationNote: parsed.data.reason ?? null } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "INSTITUTION_CONTROL_UPDATED", targetType: "Tenant", targetId: id, metadata: { fromStatus: existing.status, status: tenant.status, verified: Boolean(tenant.verifiedAt), listedPublicly: tenant.listedPublicly, reason: parsed.data.reason ?? null } } });
      return tenant;
    });
    return { data: { id: result.id, name: result.name, code: result.code, slug: result.slug, town: result.town, region: result.region, status: result.status, listedPublicly: result.listedPublicly, verifiedAt: result.verifiedAt, createdAt: result.createdAt } };
  }

  @Get("operators")
  async operators(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    const [identities, invites] = await Promise.all([
      this.prisma.platformIdentity.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } }),
      this.prisma.platformOperatorInvite.findMany({ where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, email: true, fullName: true, role: true, expiresAt: true, createdAt: true } }),
    ]);
    return { data: identities, invites };
  }

  @Post("operators/invites")
  async inviteOperator(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ email: z.string().email().max(254), fullName: z.string().trim().min(2).max(160), role: z.enum(["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR_INVITE" });
    const email = parsed.data.email.trim().toLowerCase();
    if (await this.prisma.platformIdentity.findUnique({ where: { email }, select: { id: true } })) throw new ConflictException({ code: "OPERATOR_EXISTS" });
    const { createHash, randomBytes } = await import("node:crypto");
    await this.prisma.platformOperatorInvite.updateMany({ where: { email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    const token = randomBytes(32).toString("base64url");
    const invite = await this.prisma.platformOperatorInvite.create({ data: { email, fullName: parsed.data.fullName, role: parsed.data.role, tokenHash: createHash("sha256").update(token).digest("hex"), invitedById: actor.id, expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_OPERATOR_INVITED", targetType: "PlatformOperatorInvite", targetId: invite.id, metadata: { email, role: invite.role } } });
    return { data: { id: invite.id, email, fullName: invite.fullName, role: invite.role, expiresAt: invite.expiresAt }, token };
  }

  @Patch("operators/:id")
  async updateOperator(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ role: z.enum(["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]).optional(), active: z.boolean().optional() }).refine((value) => value.role !== undefined || value.active !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR_UPDATE" });
    if (actor.id === id && (parsed.data.active === false || parsed.data.role && parsed.data.role !== "SUPER_ADMIN")) throw new ConflictException({ code: "CANNOT_CHANGE_OWN_ACCESS" });
    const target = await this.prisma.platformIdentity.findUnique({ where: { id }, select: { id: true, email: true, role: true } });
    if (!target) throw new BadRequestException({ code: "OPERATOR_NOT_FOUND" });
    if ((parsed.data.active === false || (parsed.data.role && parsed.data.role !== "SUPER_ADMIN")) && target.role === "SUPER_ADMIN") {
      const activeAdmins = await this.prisma.platformIdentity.count({ where: { role: "SUPER_ADMIN", active: true } });
      if (activeAdmins <= 1) throw new ConflictException({ code: "LAST_SUPER_ADMIN", message: "Keep at least one active super administrator." });
    }
    const changed = await this.prisma.$transaction(async (tx) => {
      const identity = await tx.platformIdentity.update({ where: { id }, data: { ...(parsed.data.role ? { role: parsed.data.role } : {}), ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}) }, select: { id: true, fullName: true, email: true, role: true, active: true, mfaRequired: true, createdAt: true } });
      if (parsed.data.active === false) await tx.platformAuthSession.updateMany({ where: { identityId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_OPERATOR_ACCESS_CHANGED", targetType: "PlatformIdentity", targetId: id, metadata: { previousRole: target.role, nextRole: identity.role, active: identity.active } } });
      return identity;
    });
    return { data: changed };
  }

  @Patch("operator-invites/:id")
  async revokeInvite(@Req() request: PlatformRequest, @Param("id") id: string) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const result = await this.prisma.platformOperatorInvite.updateMany({ where: { id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!result.count) throw new ConflictException({ code: "INVITE_NOT_ACTIVE" });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "PLATFORM_OPERATOR_INVITE_REVOKED", targetType: "PlatformOperatorInvite", targetId: id } });
    return { data: { revoked: true } };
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

  @Post("subscriptions")
  async createSubscription(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), priceVersionId: z.string().uuid(), planName: z.string().trim().min(2).max(100), amount: z.coerce.number().nonnegative().max(9999999999), startsAt: z.string().datetime(), endsAt: z.string().datetime(), status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]) }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.endsAt ?? 0) <= new Date(parsed.data?.startsAt ?? 0)) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION" });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true } });
    if (!tenant) throw new BadRequestException({ code: "INSTITUTION_NOT_FOUND" });
    const price = await this.prisma.platformPriceVersion.findUnique({ where: { id: parsed.data.priceVersionId }, select: { planName: true, amount: true, status: true } });
    if (!price || price.status !== "APPROVED" || price.planName !== parsed.data.planName || Number(price.amount) !== parsed.data.amount) throw new BadRequestException({ code: "PRICE_VERSION_INVALID", message: "Choose an approved price version matching the plan and amount." });
    const data = await this.prisma.platformSubscription.create({ data: { tenantId: parsed.data.tenantId, priceVersionId: parsed.data.priceVersionId, planName: parsed.data.planName, amount: parsed.data.amount, startsAt: new Date(parsed.data.startsAt), endsAt: new Date(parsed.data.endsAt), status: parsed.data.status, createdById: actor.id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "SUBSCRIPTION_CREATED", targetType: "PlatformSubscription", targetId: data.id, metadata: { tenantId: data.tenantId, status: data.status, amount: String(data.amount) } } });
    return { data };
  }

  @Patch("subscriptions/:id")
  async updateSubscription(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]), expectedVersion: z.number().int().positive() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION_UPDATE" });
    const changed = await this.prisma.platformSubscription.updateMany({ where: { id, version: parsed.data.expectedVersion }, data: { status: parsed.data.status, version: { increment: 1 } } });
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
    const updated = await this.prisma.platformPriceVersion.updateMany({ where: { id, status: "DRAFT" }, data: { status: parsed.data.status, reviewedById: actor.id, reviewedAt: new Date() } });
    if (!updated.count) throw new ConflictException({ code: "PRICE_NOT_PENDING" });
    const result = await this.prisma.platformPriceVersion.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: `PRICE_VERSION_${parsed.data.status}`, targetType: "PlatformPriceVersion", targetId: id, metadata: { planName: price.planName, status: result.status } } });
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
    const item = await this.prisma.platformRefundApproval.findUnique({ where: { id }, select: { status: true, createdById: true } });
    if (!item || item.status !== "PENDING") throw new ConflictException({ code: "REFUND_NOT_PENDING" });
    if (item.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES" });
    const update = await this.prisma.platformRefundApproval.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
    if (!update.count) throw new ConflictException({ code: "REFUND_NOT_PENDING" });
    const result = await this.prisma.platformRefundApproval.findUniqueOrThrow({ where: { id } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: `REFUND_${parsed.data.status}`, targetType: "PlatformRefundApproval", targetId: id, metadata: { reviewNote: parsed.data.reviewNote, externalPayoutRequired: parsed.data.status === "APPROVED" } } });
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
    const subscription = await this.prisma.platformSubscription.findUnique({ where: { id: parsed.data.subscriptionId }, select: { tenantId: true, amount: true, currency: true } });
    if (!subscription || Number(subscription.amount) !== parsed.data.amount) throw new BadRequestException({ code: "PAYMENT_SUBSCRIPTION_MISMATCH", message: "The evidence amount must match the subscription amount." });
    const data = await this.prisma.platformPaymentApproval.create({ data: { subscriptionId: parsed.data.subscriptionId, amount: parsed.data.amount, reference: parsed.data.reference, receivedAt: new Date(parsed.data.receivedAt), tenantId: subscription.tenantId, currency: subscription.currency, createdById: actor.id, ...(parsed.data.evidenceNote ? { evidenceNote: parsed.data.evidenceNote } : {}) } });
    await this.prisma.platformAuditEvent.create({ data: { actorId: actor.id, action: "PAYMENT_EVIDENCE_SUBMITTED", targetType: "PlatformPaymentApproval", targetId: data.id, metadata: { subscriptionId: data.subscriptionId, amount: String(data.amount), reference: data.reference } } });
    return { data };
  }

  @Patch("payments/:id")
  async reviewPayment(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT_REVIEW" });
    const existing = await this.prisma.platformPaymentApproval.findUnique({ where: { id }, select: { status: true, createdById: true, subscriptionId: true } });
    if (!existing || existing.status !== "PENDING") throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
    if (existing.createdById === actor.id) throw new ForbiddenException({ code: "SEPARATION_OF_DUTIES", message: "The person who submitted evidence cannot approve it." });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformPaymentApproval.updateMany({ where: { id, status: "PENDING" }, data: { status: parsed.data.status, reviewNote: parsed.data.reviewNote, reviewedById: actor.id, reviewedAt: new Date() } });
      if (!updated.count) throw new ConflictException({ code: "PAYMENT_NOT_PENDING" });
      if (parsed.data.status === "APPROVED") await tx.platformSubscription.update({ where: { id: existing.subscriptionId }, data: { status: "ACTIVE", version: { increment: 1 } } });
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
      const updated = await tx.platformSupportGrant.update({ where: { id }, data: parsed.data.action === "APPROVE" ? { status: "APPROVED", approvedById: actor.id, approvedAt: new Date(), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } : parsed.data.action === "REJECT" ? { status: "REJECTED", approvedById: actor.id, approvedAt: new Date() } : { status: "REVOKED", revokedAt: new Date() } });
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

  @Get("activity")
  async activity(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string) {
    this.allow(request, ["SUPER_ADMIN"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const [items, total] = await Promise.all([
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { actor: { select: { fullName: true, email: true } } } }),
      this.prisma.platformAuditEvent.count(),
    ]);
    return { data: items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Get("health")
  async health(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    await this.prisma.$queryRaw`SELECT 1`;
    return { data: { api: "operational", database: "connected", checkedAt: new Date().toISOString() } };
  }
}
