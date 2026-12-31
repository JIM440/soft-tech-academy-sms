import { BadRequestException, Body, Controller, Get, Inject, Post, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { introductoryOfferRequestSchema, institutionSearchSchema } from "@academy/contracts";
import { PublicService } from "./public.service.js";

@ApiTags("public")
@Controller("v1/public")
export class PublicController {
  constructor(@Inject(PublicService) private readonly publicService: PublicService) {}

  @Get("features")
  websiteFeatures(@Query("slug") slug?: string) {
    return this.publicService.websiteFeatures(slug);
  }

  @Get("testimonials")
  websiteTestimonials() {
    return this.publicService.websiteTestimonials();
  }

  @Get("metrics")
  publicMetrics() {
    return this.publicService.publicMetrics();
  }

  @Get("institutions")
  @ApiOperation({ summary: "Find institutions that approved public listing" })
  findInstitutions(@Query() raw: Record<string, string | undefined>) {
    const parsed = institutionSearchSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_QUERY", issues: parsed.error.issues });
    return this.publicService.findInstitutions(parsed.data);
  }

  @Post("introductory-offer-requests")
  @ApiOperation({ summary: "Submit an assisted introductory-pricing enquiry" })
  createOfferRequest(@Body() body: unknown) {
    const parsed = introductoryOfferRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ code: "INVALID_REQUEST", issues: parsed.error.issues });
    return this.publicService.createOfferRequest(parsed.data);
  }

  @Get("app-distribution")
  getAppDistribution() {
    return this.publicService.getAppDistribution();
  }
}
