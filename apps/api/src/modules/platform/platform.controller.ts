import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PlatformJwtGuard, type PlatformRequest } from "../auth/platform-auth.guard.js";
import { RecoveryDrillsService } from "./recovery-drills.service.js";
import { PlatformActivityService } from "./platform-activity.service.js";
import { PlatformHealthService } from "./platform-health.service.js";
import { PlatformWebsiteContentService } from "./platform-website-content.service.js";
import { PlatformOverviewService } from "./platform-overview.service.js";
import { PlatformResourceUsageService } from "./platform-resource-usage.service.js";
import { PlatformInstitutionsService } from "./platform-institutions.service.js";
import { PlatformOffersService } from "./platform-offers.service.js";
import { PlatformStudentsService } from "./platform-students.service.js";
import { PlatformSchoolAdminInvitesService } from "./platform-school-admin-invites.service.js";
import { PlatformOperatorsService } from "./platform-operators.service.js";
import { PlatformServiceRequestsService } from "./platform-service-requests.service.js";
import { PlatformOnboardingService } from "./platform-onboarding.service.js";
import { PlatformCustomServicesService } from "./platform-custom-services.service.js";
import { PlatformPartnershipFinanceService } from "./platform-partnership-finance.service.js";
import { PlatformRefundsService } from "./platform-refunds.service.js";
import { PlatformPaymentsService } from "./platform-payments.service.js";
import { PlatformSupportAccessService } from "./platform-support-access.service.js";
import { PlatformQuotesService } from "./platform-quotes.service.js";
import { PlatformPricingService } from "./platform-pricing.service.js";
import { PlatformSubscriptionsService } from "./platform-subscriptions.service.js";
import { PlatformProfileService } from "./platform-profile.service.js";
import { PlatformAgreementsService } from "./platform-agreements.service.js";

const offerStatus = z.enum(["NEW", "CONTACTED", "QUALIFIED", "DECLINED", "CONVERTED"]);
const tenantStatus = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"]);
const quoteStatus = z.enum(["DRAFT", "SENT", "ACCEPTED", "DECLINED", "EXPIRED"]);
const parsePage = (value: string | undefined, fallback: number, max: number) => Math.min(max, Math.max(1, Number.parseInt(value ?? String(fallback), 10) || fallback));
const websiteType = z.enum(["FEATURE", "TESTIMONIAL", "METRIC"]);
const websiteStatus = z.enum(["DRAFT", "PUBLISHED", "HIDDEN"]);

@ApiTags("platform-operations")
@ApiBearerAuth()
@Controller("v1/platform")
@UseGuards(PlatformJwtGuard)
export class PlatformController {
  constructor(@Inject(RecoveryDrillsService) private readonly recoveryDrillsService: RecoveryDrillsService, @Inject(PlatformActivityService) private readonly activityService: PlatformActivityService, @Inject(PlatformHealthService) private readonly healthService: PlatformHealthService, @Inject(PlatformWebsiteContentService) private readonly websiteContentService: PlatformWebsiteContentService, @Inject(PlatformOverviewService) private readonly overviewService: PlatformOverviewService, @Inject(PlatformResourceUsageService) private readonly resourceUsageService: PlatformResourceUsageService, @Inject(PlatformInstitutionsService) private readonly institutionsService: PlatformInstitutionsService, @Inject(PlatformOffersService) private readonly offersService: PlatformOffersService, @Inject(PlatformStudentsService) private readonly studentsService: PlatformStudentsService, @Inject(PlatformSchoolAdminInvitesService) private readonly schoolAdminInvitesService: PlatformSchoolAdminInvitesService, @Inject(PlatformOperatorsService) private readonly operatorsService: PlatformOperatorsService, @Inject(PlatformServiceRequestsService) private readonly serviceRequestsService: PlatformServiceRequestsService, @Inject(PlatformOnboardingService) private readonly onboardingService: PlatformOnboardingService, @Inject(PlatformCustomServicesService) private readonly customServicesService: PlatformCustomServicesService, @Inject(PlatformPartnershipFinanceService) private readonly partnershipFinanceService: PlatformPartnershipFinanceService, @Inject(PlatformRefundsService) private readonly refundsService: PlatformRefundsService, @Inject(PlatformPaymentsService) private readonly paymentsService: PlatformPaymentsService, @Inject(PlatformSupportAccessService) private readonly supportAccessService: PlatformSupportAccessService, @Inject(PlatformQuotesService) private readonly quotesService: PlatformQuotesService, @Inject(PlatformPricingService) private readonly pricingService: PlatformPricingService, @Inject(PlatformSubscriptionsService) private readonly subscriptionsService: PlatformSubscriptionsService, @Inject(PlatformProfileService) private readonly profileService: PlatformProfileService, @Inject(PlatformAgreementsService) private readonly agreementsService: PlatformAgreementsService) {}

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
    return this.profileService.update(actor, { fullName: parsed.data.fullName, avatarUrl });
  }

  @Get("website-content")
  async websiteContent(@Req() request: PlatformRequest, @Query("type") typeInput?: string, @Query("status") statusInput?: string, @Query("query") queryInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const type = websiteType.safeParse(typeInput); const status = websiteStatus.safeParse(statusInput); const query = queryInput?.trim().slice(0, 120) ?? "";
    return this.websiteContentService.list({ ...(type.success ? { type: type.data } : {}), ...(status.success ? { status: status.data } : {}), ...(query ? { slug: { contains: query, mode: "insensitive" } } : {}) });
  }

  @Get("website-media")
  websiteMedia(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.websiteContentService.media();
  }

  @Get("website-content/:id/revisions")
  async websiteContentRevisions(@Req() request: PlatformRequest, @Param("id") id: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.websiteContentService.revisions(id);
  }

  @Post("website-content")
  async createWebsiteContent(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ type: websiteType, slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), position: z.number().int().min(0).max(10000).default(0), payload: z.record(z.string(), z.unknown()) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_WEBSITE_CONTENT" });
    return this.websiteContentService.createDraft(actor.id, parsed.data);
  }

  @Patch("website-content/:id")
  async updateWebsiteContent(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ expectedVersion: z.number().int().positive(), restoreVersion: z.number().int().positive().optional(), position: z.number().int().min(0).max(10000).optional(), payload: z.record(z.string(), z.unknown()).optional(), status: websiteStatus.optional() }).refine((value) => value.restoreVersion !== undefined ? value.position === undefined && value.payload === undefined && value.status === undefined : value.position !== undefined || value.payload !== undefined || value.status !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_WEBSITE_CONTENT_UPDATE" });
    if (parsed.data.status === "PUBLISHED" && actor.role !== "SUPER_ADMIN") throw new ForbiddenException({ code: "SUPER_ADMIN_PUBLICATION_REQUIRED" });
    return this.websiteContentService.update(id, actor.id, parsed.data);
  }


  @Get("overview")
  async overview(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return this.overviewService.get();
  }

  @Get("resource-usage")
  async resourceUsage(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = tenantStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { code: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    return this.resourceUsageService.list(page, pageSize, where);
  }

  @Get("institutions")
  async institutions(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 10, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = tenantStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ name: { contains: query, mode: "insensitive" as const } }, { code: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    return this.institutionsService.list(page, pageSize, where);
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
    return this.institutionsService.create(actor.id, parsed.data);
  }

  @Get("students")
  async platformStudents(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN"]);
    if (!tenantId || !z.string().uuid().safeParse(tenantId).success) throw new BadRequestException({ code: "INSTITUTION_REQUIRED", message: "Choose an institution before viewing its student records." });
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 100);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = z.enum(["ACTIVE", "ARCHIVED", "GRADUATED"]).safeParse(statusInput);
    return this.studentsService.list(tenantId, page, pageSize, query, status.success ? status.data : undefined);
  }

  @Patch("students/:tenantId/:id")
  async updatePlatformStudent(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    if (!z.string().uuid().safeParse(tenantId).success || !z.string().uuid().safeParse(id).success) throw new BadRequestException({ code: "INVALID_STUDENT_REFERENCE" });
    const parsed = z.object({ lifecycleStatus: z.enum(["ACTIVE", "ARCHIVED", "GRADUATED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_STUDENT_STATUS" });
    return this.studentsService.update(actor.id, tenantId, id, parsed.data.lifecycleStatus);
  }

  @Post("institutions/:id/admin-invites")
  async inviteSchoolAdministrator(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ fullName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(254) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SCHOOL_ADMIN_INVITE" });
    return this.schoolAdminInvitesService.create(actor.id, id, parsed.data.fullName, parsed.data.email);
  }

  @Get("offer-requests")
  async offerRequests(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("query") queryInput?: string, @Query("status") statusInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 10, 50);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    const status = offerStatus.safeParse(statusInput);
    const where = { ...(status.success ? { status: status.data } : {}), ...(query ? { OR: [{ institutionName: { contains: query, mode: "insensitive" as const } }, { contactName: { contains: query, mode: "insensitive" as const } }, { email: { contains: query, mode: "insensitive" as const } }, { town: { contains: query, mode: "insensitive" as const } }] } : {}) };
    return this.offersService.list(page, pageSize, where);
  }

  @Patch("offer-requests/:id")
  async updateOffer(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: offerStatus.optional(), assignedToEmail: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).nullable().optional(), internalNotes: z.string().trim().max(1000).nullable().optional() }).refine((value) => value.status !== undefined || value.assignedToEmail !== undefined || value.internalNotes !== undefined).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OFFER_STATUS" });
    return this.offersService.update(actor.id, id, parsed.data);
  }

  @Patch("institutions/:id")
  async updateInstitution(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ status: tenantStatus, verified: z.boolean(), listedPublicly: z.boolean(), reason: z.string().trim().max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_INSTITUTION_UPDATE" });
    if (["SUSPENDED", "ARCHIVED"].includes(parsed.data.status) && !parsed.data.reason) throw new BadRequestException({ code: "REASON_REQUIRED", message: "A reason is required to suspend or archive an institution." });
    if (parsed.data.status === "ACTIVE" && !parsed.data.verified) throw new BadRequestException({ code: "VERIFICATION_REQUIRED", message: "Verify the institution before activating it." });
    return this.institutionsService.update(actor.id, id, parsed.data);
  }

  @Get("operators")
  async operators(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string) {
    this.allow(request, ["SUPER_ADMIN"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 100);
    return this.operatorsService.list(page, pageSize);
  }

  @Post("operators")
  async createOperator(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ email: z.string().trim().email().max(254), fullName: z.string().trim().min(2).max(160), password: z.string().min(8).max(200), role: z.enum(["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR" });
    return this.operatorsService.create(actor.id, parsed.data);
  }

  @Patch("operators/:id")
  async updateOperator(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ active: z.boolean() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_OPERATOR_UPDATE" });
    if (actor.id === id && parsed.data.active === false) throw new ConflictException({ code: "CANNOT_CHANGE_OWN_ACCESS" });
    return this.operatorsService.setActive(actor.id, id, parsed.data.active);
  }

  @Get("quotes")
  async quotes(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return this.quotesService.list();
  }

  @Post("quotes")
  async createQuote(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ offerRequestId: z.string().uuid().optional(), tenantId: z.string().uuid().optional(), institutionName: z.string().trim().min(2).max(160), contactName: z.string().trim().min(2).max(120), email: z.string().email().max(254), studentCountBand: z.string().min(1).max(24), amount: z.coerce.number().positive().max(9999999999), validUntil: z.string().datetime(), notes: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_QUOTE" });
    return this.quotesService.create(actor.id, parsed.data);
  }

  @Patch("quotes/:id")
  async updateQuote(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: quoteStatus }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_QUOTE_STATUS" });
    return this.quotesService.update(actor.id, actor.role, id, parsed.data.status);
  }

  @Get("subscriptions")
  async subscriptions(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return this.subscriptionsService.list();
  }

  @Get("agreements")
  async institutionAgreements(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.agreementsService.list(tenantId);
  }

  @Post("agreements")
  async generateInstitutionAgreement(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), title: z.string().trim().min(4).max(180), planName: z.string().trim().min(2).max(100), amount: z.number().nonnegative().max(9999999999), currency: z.string().trim().length(3).transform((value) => value.toUpperCase()), scope: z.string().trim().min(10).max(3000), paymentTerms: z.string().trim().min(5).max(1000), validFrom: z.string().datetime({ offset: true }), validUntil: z.string().datetime({ offset: true }) }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.validUntil ?? 0) <= new Date(parsed.data?.validFrom ?? 0)) throw new BadRequestException({ code: "INVALID_INSTITUTION_AGREEMENT" });
    return this.agreementsService.create(actor.id, parsed.data);
  }

  @Patch("agreements/:id")
  async issueInstitutionAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]); const parsed = z.object({ status: z.literal("ISSUED") }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_AGREEMENT_ACTION" });
    return this.agreementsService.issue(actor.id, id);
  }

  @Post("agreements/:id/download")
  async downloadInstitutionAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Query("tenantId") tenantId?: string) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.agreementsService.download(actor.id, id, tenantId);
  }

  @Post("subscriptions")
  async createSubscription(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), priceVersionId: z.string().uuid(), planName: z.string().trim().min(2).max(100), amount: z.coerce.number().nonnegative().max(9999999999), startsAt: z.string().datetime(), endsAt: z.string().datetime(), status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]) }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.endsAt ?? 0) <= new Date(parsed.data?.startsAt ?? 0)) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION" });
    return this.subscriptionsService.create(actor.id, parsed.data);
  }

  @Patch("subscriptions/:id")
  async updateSubscription(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ status: z.enum(["TRIAL", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"]), expectedVersion: z.number().int().positive() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUBSCRIPTION_UPDATE" });
    return this.subscriptionsService.update(actor.id, id, parsed.data.status, parsed.data.expectedVersion);
  }

  @Get("pricing")
  async pricing(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    return this.pricingService.list();
  }

  @Post("pricing")
  async proposePrice(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ planName: z.string().trim().min(2).max(100), amount: z.coerce.number().nonnegative().max(9999999999), effectiveAt: z.string().datetime(), notes: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PRICE_VERSION" });
    return this.pricingService.propose(actor.id, parsed.data);
  }

  @Patch("pricing/:id")
  async reviewPrice(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PRICE_REVIEW" });
    return this.pricingService.review(actor.id, id, parsed.data.status);
  }

  @Get("refunds")
  async refunds(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER", "COMMERCIAL_SUPPORT"]);
    return this.refundsService.list();
  }

  @Post("refunds")
  async requestRefund(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ paymentId: z.string().uuid(), amount: z.coerce.number().positive().max(9999999999), reason: z.string().trim().min(10).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REFUND_REQUEST" });
    return this.refundsService.request(actor.id, parsed.data);
  }

  @Patch("refunds/:id")
  async reviewRefund(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REFUND_REVIEW" });
    return this.refundsService.review(actor.id, id, parsed.data.status, parsed.data.reviewNote);
  }

  @Get("payments")
  async payments(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    return this.paymentsService.list();
  }

  @Post("payments")
  async recordPayment(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ subscriptionId: z.string().uuid(), amount: z.coerce.number().positive().max(9999999999), reference: z.string().trim().min(2).max(120), receivedAt: z.string().datetime(), evidenceNote: z.string().max(1000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT_EVIDENCE" });
    return this.paymentsService.record(actor.id, parsed.data);
  }

  @Patch("payments/:id")
  async reviewPayment(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED", "REVERSED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PAYMENT_REVIEW" });
    return this.paymentsService.review(actor.id, id, parsed.data.status, parsed.data.reviewNote);
  }

  @Get("support-grants")
  async supportGrants(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.supportAccessService.list();
  }

  @Post("support-grants")
  async requestSupport(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), reason: z.string().trim().min(10).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUPPORT_REQUEST" });
    return this.supportAccessService.request(actor.id, parsed.data.tenantId, parsed.data.reason);
  }

  @Patch("support-grants/:id")
  async decideSupport(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    const parsed = z.object({ action: z.enum(["APPROVE", "REJECT", "REVOKE"]), reason: z.string().trim().min(3).max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SUPPORT_DECISION" });
    return this.supportAccessService.decide(actor.id, id, parsed.data.action, parsed.data.reason);
  }

  @Get("support-grants/:id/metadata")
  async supportMetadata(@Req() request: PlatformRequest, @Param("id") id: string) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.supportAccessService.metadata(actor.id, id);
  }
  @Get("service-requests")
  async serviceRequests(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string, @Query("status") statusInput?: string, @Query("query") queryInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    const statuses = z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]).safeParse(statusInput);
    const query = queryInput?.trim().slice(0, 120) ?? "";
    return this.serviceRequestsService.list(page, pageSize, statuses.success ? statuses.data : undefined, query);
  }

  @Patch("service-requests/:tenantId/:id")
  async updateServiceRequest(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SERVICE_REQUEST_STATUS" });
    return this.serviceRequestsService.update(actor.id, tenantId, id, parsed.data.status);
  }

  @Get("onboarding-tracks")
  async onboardingTracks(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.onboardingService.list();
  }

  @Patch("onboarding-tracks/:tenantId")
  async updateOnboardingTrack(@Req() request: PlatformRequest, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ migrationStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "BLOCKED", "COMPLETED"]).optional(), migrationTargetAt: z.string().datetime({ offset: true }).nullable().optional(), trainingStatus: z.enum(["NOT_SCHEDULED", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "BLOCKED"]).optional(), trainingTargetAt: z.string().datetime({ offset: true }).nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() }).refine((value) => Object.values(value).some((entry) => entry !== undefined)).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_ONBOARDING_TRACK" });
    return this.onboardingService.update(actor.id, tenantId, parsed.data);
  }

  @Get("custom-services")
  async customServices(@Req() request: PlatformRequest, @Query("tenantId") tenantId?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    return this.customServicesService.list(tenantId);
  }

  @Post("custom-services")
  async createCustomService(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ tenantId: z.string().uuid(), title: z.string().trim().min(4).max(180), scope: z.string().trim().min(10).max(3000), notes: z.string().trim().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CUSTOM_SERVICE" });
    return this.customServicesService.create(actor.id, parsed.data);
  }

  @Patch("custom-services/:id")
  async updateCustomService(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT"]);
    const parsed = z.object({ status: z.enum(["SCOPED", "PROPOSED", "APPROVED", "IN_PROGRESS", "COMPLETED", "DECLINED", "CANCELLED"]), expectedVersion: z.number().int().positive(), amount: z.number().nonnegative().max(9999999999).optional(), targetAt: z.string().datetime({ offset: true }).nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_CUSTOM_SERVICE_UPDATE" });
    return this.customServicesService.update(actor.id, id, parsed.data);
  }

  @Get("partnership-finance")
  async partnershipFinance(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    return this.partnershipFinanceService.overview();
  }

  @Post("partnership-finance/agreements")
  async proposePartnershipAgreement(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ partnerOneName: z.string().trim().min(2).max(160), partnerOneShareBps: z.number().int().min(0).max(10000), partnerTwoName: z.string().trim().min(2).max(160), partnerTwoShareBps: z.number().int().min(0).max(10000), termsSummary: z.string().trim().min(20).max(3000), signedCopyReference: z.string().trim().max(500).optional(), effectiveAt: z.string().datetime() }).refine((value) => value.partnerOneShareBps + value.partnerTwoShareBps === 10000).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARTNERSHIP_AGREEMENT", message: "Partner shares must total 100 percent." });
    return this.partnershipFinanceService.proposeAgreement(actor.id, parsed.data);
  }

  @Patch("partnership-finance/agreements/:id")
  async reviewPartnershipAgreement(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PARTNERSHIP_REVIEW" });
    return this.partnershipFinanceService.reviewAgreement(actor.id, id, parsed.data.status);
  }

  @Post("partnership-finance/expenses")
  async submitPlatformExpense(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ category: z.string().trim().min(2).max(100), description: z.string().trim().min(10).max(1000), amount: z.coerce.number().positive().max(999999999999), spentAt: z.string().datetime(), evidenceRef: z.string().trim().max(500).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_PLATFORM_EXPENSE" });
    return this.partnershipFinanceService.submitExpense(actor.id, parsed.data);
  }

  @Patch("partnership-finance/expenses/:id")
  async reviewPlatformExpense(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_EXPENSE_REVIEW" });
    return this.partnershipFinanceService.reviewExpense(actor.id, id, parsed.data.status, parsed.data.reviewNote);
  }

  @Post("partnership-finance/snapshots")
  async createFinanceSnapshot(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ periodStart: z.string().datetime(), periodEnd: z.string().datetime() }).safeParse(body);
    if (!parsed.success || new Date(parsed.data?.periodEnd ?? 0) <= new Date(parsed.data?.periodStart ?? 0)) throw new BadRequestException({ code: "INVALID_FINANCE_PERIOD" });
    return this.partnershipFinanceService.createSnapshot(actor.id, parsed.data.periodStart, parsed.data.periodEnd);
  }

  @Patch("partnership-finance/snapshots/:id")
  async reviewFinanceSnapshot(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_SNAPSHOT_REVIEW" });
    return this.partnershipFinanceService.reviewSnapshot(actor.id, id, parsed.data.status);
  }

  @Post("partnership-finance/snapshots/:snapshotId/distributions")
  async recordPartnerDistribution(@Req() request: PlatformRequest, @Param("snapshotId") snapshotId: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ partnerName: z.string().trim().min(2).max(160), amount: z.coerce.number().positive().max(99999999999999), reference: z.string().trim().min(2).max(120), distributedAt: z.string().datetime() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_DISTRIBUTION" });
    return this.partnershipFinanceService.recordDistribution(actor.id, snapshotId, parsed.data);
  }

  @Patch("partnership-finance/distributions/:id")
  async reviewPartnerDistribution(@Req() request: PlatformRequest, @Param("id") id: string, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN", "FINANCE_APPROVER"]);
    const parsed = z.object({ status: z.enum(["APPROVED", "REJECTED"]), reviewNote: z.string().trim().min(3).max(500) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_DISTRIBUTION_REVIEW" });
    return this.partnershipFinanceService.reviewDistribution(actor.id, id, parsed.data.status, parsed.data.reviewNote);
  }

  @Get("activity")
  async activity(@Req() request: PlatformRequest, @Query("page") pageInput?: string, @Query("pageSize") pageSizeInput?: string) {
    this.allow(request, ["SUPER_ADMIN", "COMMERCIAL_SUPPORT", "FINANCE_APPROVER"]);
    const page = parsePage(pageInput, 1, 100_000); const pageSize = parsePage(pageSizeInput, 20, 50);
    return this.activityService.list(page, pageSize);
  }

  @Get("health")
  async health(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    return this.healthService.check();
  }

  @Get("recovery-drills")
  async recoveryDrills(@Req() request: PlatformRequest) {
    this.allow(request, ["SUPER_ADMIN"]);
    return this.recoveryDrillsService.list();
  }

  @Post("recovery-drills")
  async recordRecoveryDrill(@Req() request: PlatformRequest, @Body() body: unknown) {
    const actor = this.allow(request, ["SUPER_ADMIN"]);
    return this.recoveryDrillsService.record(actor, body);
  }
}
