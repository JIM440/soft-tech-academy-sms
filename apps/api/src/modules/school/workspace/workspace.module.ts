import { Module } from "@nestjs/common";
import { InstitutionExportController } from "./institution-export.controller.js";
import { SchoolWorkspaceController } from "./school-workspace.controller.js";
import { InstitutionExportService } from "./institution-export.service.js";
import { SchoolDocumentsService } from "./school-documents.service.js";
import { SchoolRequestsService } from "./school-requests.service.js";
import { InstitutionAgreementsService } from "./institution-agreements.service.js";
import { InstitutionProfileService } from "./institution-profile.service.js";
import { SchoolAuditService } from "./school-audit.service.js";
import { SchoolFeesService } from "./school-fees.service.js";

@Module({ controllers: [SchoolWorkspaceController, InstitutionExportController], providers: [InstitutionExportService, SchoolDocumentsService, SchoolRequestsService, InstitutionAgreementsService, InstitutionProfileService, SchoolAuditService, SchoolFeesService] })
export class WorkspaceModule {}
