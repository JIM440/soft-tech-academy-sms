import { z } from "zod";

export const localeSchema = z.enum(["en", "fr"]);
export type Locale = z.infer<typeof localeSchema>;

export const institutionSearchSchema = z.object({
  query: z.string().trim().max(100).optional(),
  slug: z.string().trim().max(80).optional(),
  town: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  division: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(12),
});
export type InstitutionSearch = z.infer<typeof institutionSearchSchema>;

export const introductoryOfferRequestSchema = z.object({
  institutionName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  phone: z.string().trim().min(6).max(30),
  town: z.string().trim().min(2).max(100),
  studentCountBand: z.enum(["under-200", "200-500", "501-1000", "over-1000"]).optional(),
  locale: localeSchema,
});
export type IntroductoryOfferRequest = z.infer<typeof introductoryOfferRequestSchema>;

export const schoolSignInSchema = z.object({
  tenantSlug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});
export type SchoolSignIn = z.infer<typeof schoolSignInSchema>;

export const refreshSessionSchema = z.object({
  tenantSlug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  sessionId: z.string().uuid(),
  refreshToken: z.string().min(32).max(200),
});

export const markValueSchema = z.object({
  assessmentId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  score: z.number().min(0).max(100).nullable(),
  competencyCode: z.string().trim().min(1).max(24).nullable().optional(),
  status: z.enum(["SCORED", "ABSENT", "EXEMPT", "MISSING"]),
  expectedVersion: z.number().int().nonnegative(),
});
export type MarkValue = z.infer<typeof markValueSchema>;
