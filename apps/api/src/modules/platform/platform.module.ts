import { Module } from "@nestjs/common";
import { PlatformController } from "./platform.controller.js";
import { RecoveryDrillsService } from "./recovery-drills.service.js";
import { PlatformActivityService } from "./platform-activity.service.js";
import { PlatformHealthService } from "./platform-health.service.js";
import { PlatformWebsiteContentService } from "./platform-website-content.service.js";
import { PlatformOverviewService } from "./platform-overview.service.js";
import { PlatformResourceUsageService } from "./platform-resource-usage.service.js";
import { PlatformInstitutionsService } from "./platform-institutions.service.js";
import { PlatformOffersService } from "./platform-offers.service.js";
import { PlatformStudentsService } from "./platform-students.service.js";
import { PlatformSchoolAdminInvitesService } from "./platform-school-admin-invites.service.js";
import { PlatformOperatorsService } from "./platform-operators.service.js";
import { PlatformServiceRequestsService } from "./platform-service-requests.service.js";
import { PlatformOnboardingService } from "./platform-onboarding.service.js";
import { PlatformCustomServicesService } from "./platform-custom-services.service.js";
import { PlatformPartnershipFinanceService } from "./platform-partnership-finance.service.js";
import { PlatformRefundsService } from "./platform-refunds.service.js";
import { PlatformPaymentsService } from "./platform-payments.service.js";
import { PlatformSupportAccessService } from "./platform-support-access.service.js";
import { PlatformQuotesService } from "./platform-quotes.service.js";
import { PlatformPricingService } from "./platform-pricing.service.js";
import { PlatformSubscriptionsService } from "./platform-subscriptions.service.js";
import { PlatformProfileService } from "./platform-profile.service.js";
import { PlatformAgreementsService } from "./platform-agreements.service.js";

@Module({ controllers: [PlatformController], providers: [RecoveryDrillsService, PlatformActivityService, PlatformHealthService, PlatformWebsiteContentService, PlatformOverviewService, PlatformResourceUsageService, PlatformInstitutionsService, PlatformOffersService, PlatformStudentsService, PlatformSchoolAdminInvitesService, PlatformOperatorsService, PlatformServiceRequestsService, PlatformOnboardingService, PlatformCustomServicesService, PlatformPartnershipFinanceService, PlatformRefundsService, PlatformPaymentsService, PlatformSupportAccessService, PlatformQuotesService, PlatformPricingService, PlatformSubscriptionsService, PlatformProfileService, PlatformAgreementsService] })
export class PlatformModule {}
