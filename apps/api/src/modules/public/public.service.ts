import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client.js";
import { introductoryOfferRequestSchema, institutionSearchSchema } from "@academy/contracts";
import type { z } from "zod";
import { PrismaService } from "../../prisma.service.js";

type InstitutionSearch = z.infer<typeof institutionSearchSchema>;
type OfferRequest = z.infer<typeof introductoryOfferRequestSchema>;
const asRecord = (value: unknown): Record<string, unknown> | null => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;

@Injectable()
export class PublicService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async websiteFeatures(slug?: string) {
    const data = await this.prisma.platformWebsiteContent.findMany({ where: { type: "FEATURE", status: "PUBLISHED", ...(slug ? { slug: slug.trim().slice(0, 120) } : {}) }, orderBy: [{ position: "asc" }, { slug: "asc" }], select: { slug: true, position: true, payload: true, updatedAt: true } });
    return { data };
  }

  async websiteTestimonials() {
    const data = await this.prisma.platformWebsiteContent.findMany({ where: { type: "TESTIMONIAL", status: "PUBLISHED" }, orderBy: [{ position: "asc" }, { slug: "asc" }], select: { slug: true, position: true, payload: true, updatedAt: true } });
    const approvedMedia = new Set((process.env.PUBLIC_MEDIA_APPROVED_PATHS ?? "").split(",").map((item) => item.trim()).filter(Boolean));
    return { data: data.filter((item) => { const payload = asRecord(item.payload); const translations = asRecord(payload?.quoteTranslation); return Boolean(payload && payload.publicationConsent === true && typeof payload.mediaApprovalRecord === "string" && approvedMedia.has(String(payload.imageUrl)) && typeof payload.fullName === "string" && typeof payload.role === "string" && typeof payload.institution === "string" && typeof translations?.en === "string" && typeof translations?.fr === "string"); }) };
  }

  async publicMetrics() {
    const data = await this.prisma.platformWebsiteContent.findMany({ where: { type: "METRIC", status: "PUBLISHED" }, orderBy: [{ position: "asc" }, { slug: "asc" }], select: { slug: true, position: true, payload: true, updatedAt: true } });
    return { data: data.filter((item) => { const payload = asRecord(item.payload); const label = asRecord(payload?.label); const verifiedAt = typeof payload?.verifiedAt === "string" ? Date.parse(payload.verifiedAt) : Number.NaN; return Boolean(payload && payload.publicDisclosure === true && typeof payload.metricApprovalRecord === "string" && typeof payload.source === "string" && Number.isFinite(verifiedAt) && verifiedAt <= Date.now() && (typeof payload.value === "string" || (typeof payload.value === "number" && Number.isFinite(payload.value))) && typeof label?.en === "string" && typeof label?.fr === "string"); }) };
  }

  async findInstitutions({ query, slug, town, region, division, page, pageSize }: InstitutionSearch) {
    const where: Prisma.TenantWhereInput = {
      listedPublicly: true,
      status: "ACTIVE",
      ...(town ? { town: { contains: town, mode: "insensitive" } } : {}),
      ...(region ? { region: { contains: region, mode: "insensitive" } } : {}),
      ...(division ? { division: { contains: division, mode: "insensitive" } } : {}),
      ...(slug ? { slug: { equals: slug, mode: "insensitive" } } : {}),
      ...(query ? { OR: [
        { name: { contains: query, mode: "insensitive" } },
        { town: { contains: query, mode: "insensitive" } },
        { code: { equals: query, mode: "insensitive" } },
      ] } : {}),
    };
    const [institutions, total] = await Promise.all([
      this.prisma.tenant.findMany({ where, select: { id: true, code: true, slug: true, name: true, town: true, region: true, coverAssetId: true }, orderBy: [{ name: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.tenant.count({ where }),
    ]);
    return { data: institutions, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }

  async createOfferRequest(input: OfferRequest) {
    const request = await this.prisma.introductoryOfferRequest.create({ data: { ...input, studentCountBand: input.studentCountBand ?? "not-provided" }, select: { id: true, createdAt: true } });
    return { data: request, message: "Your enquiry has been received. Our onboarding team will contact you." };
  }

  getAppDistribution() {
    const playStoreUrl = process.env.GOOGLE_PLAY_URL;
    let approvedUrl: string | null = null;
    if (playStoreUrl) {
      try {
        const parsed = new URL(playStoreUrl);
        if (parsed.protocol === "https:" && parsed.hostname === "play.google.com" && parsed.pathname.startsWith("/store/apps/")) approvedUrl = parsed.toString();
      } catch { approvedUrl = null; }
    }
    return { status: approvedUrl ? "available" : "coming-soon", googlePlayUrl: approvedUrl };
  }
}
