import type { MetadataRoute } from "next";
import { features, publishedFeatureCopy, solutions } from "./features/content";

const origin = process.env.NEXT_PUBLIC_MARKETING_URL ?? "https://softtechacademy.cm";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const today = new Date();
  const published = await publishedFeatureCopy();
  const visibleFeatures = published === null ? features : features.filter((feature) => published.has(feature.slug));
  return ["", "/features", ...visibleFeatures.map(({ slug }) => `/features/${slug}`), ...solutions.map(({ slug }) => `/solutions/${slug}`)].map((path) => ({ url: `${origin}${path}`, lastModified: today, alternates: { languages: { en: `${origin}${path}?lang=en`, fr: `${origin}${path}?lang=fr` } } }));
}
