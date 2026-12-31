import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma.service.js";

@Injectable()
export class PlatformHealthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { data: { api: "operational", database: "connected", checkedAt: new Date().toISOString() } };
  }
}
