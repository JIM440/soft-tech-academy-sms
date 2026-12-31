import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

type ProfileInput = { name: string; town: string; region: string; division: string };

@Injectable()
export class InstitutionProfileService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(tenantId: string) {
    const data = await this.prisma.withTenant(tenantId, (tx) => tx.tenant.findUnique({ where: { id: tenantId }, select: { id: true, code: true, slug: true, name: true, town: true, region: true, division: true, status: true, logoAssetId: true, verifiedAt: true } }));
    if (!data) throw new ForbiddenException({ code: "TENANT_NOT_AVAILABLE" });
    return { data };
  }

  async update(tenantId: string, actorId: string, requestId: string, input: ProfileInput) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const data = await tx.tenant.update({ where: { id: tenantId }, data: input, select: { id: true, code: true, slug: true, name: true, town: true, region: true, division: true, status: true, logoAssetId: true, verifiedAt: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "SCHOOL_PROFILE_UPDATED", targetType: "Tenant", targetId: tenantId, requestId } });
      return { data };
    });
  }
}
