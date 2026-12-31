import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { z } from "zod";

@Injectable()
export class PlatformWebsiteContentService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(where: Prisma.PlatformWebsiteContentWhereInput) {
    return { data: await this.prisma.platformWebsiteContent.findMany({ where, orderBy: [{ type: "asc" }, { position: "asc" }, { slug: "asc" }] }) };
  }
  async revisions(id: string) {
    return { data: await this.prisma.platformWebsiteContentRevision.findMany({ where: { websiteContentId: id }, orderBy: { version: "desc" }, take: 50, select: { id: true, version: true, status: true, position: true, payload: true, changedById: true, createdAt: true } }) };
  }
  media() {
    return { data: (process.env.PUBLIC_MEDIA_APPROVED_PATHS ?? "").split(",").map((item) => item.trim()).filter((item) => /^\/reference\/[a-zA-Z0-9._/-]+$/.test(item) && !item.includes("..")) };
  }
  async createDraft(actorId: string, input: { type: "FEATURE" | "TESTIMONIAL" | "METRIC"; slug: string; position: number; payload: Record<string, unknown> }) {
    const data = await this.prisma.platformWebsiteContent.create({ data: { ...input, payload: input.payload as Prisma.InputJsonObject, updatedById: actorId } });
    await this.prisma.platformAuditEvent.create({ data: { actorId, action: "WEBSITE_CONTENT_DRAFT_CREATED", targetType: "PlatformWebsiteContent", targetId: data.id, metadata: { type: data.type, slug: data.slug } } });
    return { data };
  }
  async update(id: string, actorId: string, changes: { expectedVersion: number; restoreVersion?: number | undefined; position?: number | undefined; payload?: Record<string, unknown> | undefined; status?: "DRAFT" | "PUBLISHED" | "HIDDEN" | undefined }, ) {
    const data = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.platformWebsiteContent.findUnique({ where: { id } });
      if (!existing) throw new BadRequestException({ code: "WEBSITE_CONTENT_NOT_FOUND" });
      if (existing.version !== changes.expectedVersion) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT", currentVersion: existing.version });
      const revision = changes.restoreVersion === undefined ? null : await tx.platformWebsiteContentRevision.findUnique({ where: { websiteContentId_version: { websiteContentId: id, version: changes.restoreVersion } } });
      if (changes.restoreVersion !== undefined && !revision) throw new BadRequestException({ code: "WEBSITE_CONTENT_REVISION_NOT_FOUND" });
      const nextPayload = revision?.payload ?? changes.payload ?? existing.payload;
      const nextStatus = revision ? "DRAFT" : changes.status;
      if (nextStatus === "PUBLISHED") this.validatePublication(existing.type, existing.slug, nextPayload);
      const updated = await tx.platformWebsiteContent.updateMany({ where: { id, version: changes.expectedVersion }, data: { ...(revision ? { payload: revision.payload as Prisma.InputJsonObject, position: revision.position, status: "DRAFT" as const } : { ...(changes.position !== undefined ? { position: changes.position } : {}), ...(changes.payload ? { payload: changes.payload as Prisma.InputJsonObject } : {}), ...(changes.status ? { status: changes.status } : {}) }), version: { increment: 1 }, updatedById: actorId } });
      if (!updated.count) throw new ConflictException({ code: "WEBSITE_CONTENT_VERSION_CONFLICT" });
      await tx.platformWebsiteContentRevision.create({ data: { websiteContentId: id, version: existing.version, status: existing.status, position: existing.position, payload: existing.payload as Prisma.InputJsonValue, changedById: actorId } });
      const restored = await tx.platformWebsiteContent.findUniqueOrThrow({ where: { id } });
      await tx.platformAuditEvent.create({ data: { actorId, action: revision ? "WEBSITE_CONTENT_RESTORED" : `WEBSITE_CONTENT_${restored.status}`, targetType: "PlatformWebsiteContent", targetId: id, metadata: { type: restored.type, slug: restored.slug, version: restored.version, ...(revision ? { restoredVersion: changes.restoreVersion } : {}) } } });
      return restored;
    });
    return { data };
  }
  private validatePublication(type: "FEATURE" | "TESTIMONIAL" | "METRIC", slug: string, payload: unknown) {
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

}
