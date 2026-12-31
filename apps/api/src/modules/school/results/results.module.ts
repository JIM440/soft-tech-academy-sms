import { Module } from "@nestjs/common";
import { ReportsController } from "./reports.controller.js";
import { ResultWorkflowController } from "./result-workflow.controller.js";
import { ResultOptionsService } from "./result-options.service.js";
import { ResultReconciliationService } from "./result-reconciliation.service.js";
import { ResultPublicationService } from "./result-publication.service.js";
import { ResultRunService } from "./result-run.service.js";
import { ResultSubmissionService } from "./result-submission.service.js";
import { ResultReviewService } from "./result-review.service.js";
import { ResultApprovalService } from "./result-approval.service.js";
import { ReportsService } from "./reports.service.js";

@Module({ controllers: [ResultWorkflowController, ReportsController], providers: [ResultOptionsService, ResultReconciliationService, ResultPublicationService, ResultRunService, ResultSubmissionService, ResultReviewService, ResultApprovalService, ReportsService] })
export class ResultsModule {}
