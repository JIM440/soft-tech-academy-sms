import { Module } from "@nestjs/common";
import { InstitutionExportController } from "./institution-export.controller.js";
import { SchoolWorkspaceController } from "./school-workspace.controller.js";

@Module({ controllers: [SchoolWorkspaceController, InstitutionExportController] })
export class WorkspaceModule {}
