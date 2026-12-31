import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";
import type { Prisma } from "../../generated/prisma/client.js";

@Injectable()
export class PlatformActivityService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(page: number, pageSize: number) {
    const [items, total] = await Promise.all([
      this.prisma.platformAuditEvent.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { actor: { select: { fullName: true, email: true } } } }),
      this.prisma.platformAuditEvent.count(),
    ]);
    return { data: await this.withNames(items), page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async withNames<T extends { targetType: string; targetId: string | null; metadata: Prisma.JsonValue | null }>(events: T[]) {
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
}
