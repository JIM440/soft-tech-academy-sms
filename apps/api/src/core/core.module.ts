import { Global, Module } from "@nestjs/common";
import { ObjectStorageService } from "../object-storage.service.js";
import { PrismaService } from "../prisma.service.js";

@Global()
@Module({ providers: [PrismaService, ObjectStorageService], exports: [PrismaService, ObjectStorageService] })
export class CoreModule {}
