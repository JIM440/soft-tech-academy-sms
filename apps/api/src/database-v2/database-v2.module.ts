import { Module } from "@nestjs/common";
import { V2PrismaService } from "./v2-prisma.service.js";

@Module({
  providers: [V2PrismaService],
  exports: [V2PrismaService],
})
export class DatabaseV2Module {}
