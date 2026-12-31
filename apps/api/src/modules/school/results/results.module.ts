import { Module } from "@nestjs/common";
import { ReportsController } from "./reports.controller.js";
import { ResultWorkflowController } from "./result-workflow.controller.js";

@Module({ controllers: [ResultWorkflowController, ReportsController] })
export class ResultsModule {}
