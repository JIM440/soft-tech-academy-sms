import { Module } from "@nestjs/common";
import { AcademicSectionsController } from "./academic-sections.controller.js";
import { ClassCouncilController } from "./class-council.controller.js";

@Module({ controllers: [AcademicSectionsController, ClassCouncilController] })
export class AcademicModule {}
