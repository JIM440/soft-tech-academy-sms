import type { MetadataRoute } from "next";
import { features, solutions } from "./features/content";

const origin = process.env.NEXT_PUBLIC_MARKETING_URL ?? "https://softtechacademy.cm";
export default function sitemap(): MetadataRoute.Sitemap {
  const today = new Date();
  return ["", "/features", ...features.map(({ slug }) => `/features/${slug}`), ...solutions.map(({ slug }) => `/solutions/${slug}`)].map((path) => ({ url: `${origin}${path}`, lastModified: today, alternates: { languages: { en: `${origin}${path}?lang=en`, fr: `${origin}${path}?lang=fr` } } }));
}
