import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Param, Patch, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PrismaService } from "./prisma.service.js";
import { PlatformJwtGuard, type PlatformRequest } from "./platform-auth.guard.js";

const offerStatus = z.enum(["NEW", "CONTACTED", "QUALIFIED", "DECLINED", "CONVERTED"]);
const tenantStatus = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"]);
const parsePage = (value: string | undefined, fallback: number, max: number) => Math.min(max, Math.max(1, Number.parseInt(value ?? String(fallback), 10) || fallback));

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
      this.prisma.tenant.findMany({ where, orderBy: [{ createdAt: "desc" }, { name: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, name: true, code: true, slug: true, town: true, region: true, status: true, listedPublicly: true, createdAt: true } }),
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
