import { Module } from "@nestjs/common";
import { AcademicSectionsController } from "./academic-sections.controller.js";
import { ClassCouncilController } from "./class-council.controller.js";
import { ClassCouncilService } from "./class-council.service.js";
import { AcademicSectionsService } from "./academic-sections.service.js";

@Module({ controllers: [AcademicSectionsController, ClassCouncilController], providers: [ClassCouncilService, AcademicSectionsService] })
export class AcademicModule {}
