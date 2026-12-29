import type { MetadataRoute } from "next";
const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const today = new Date();
  return ["", "/features"].map((path) => ({ url: `${origin}${path}`, lastModified: today, alternates: { languages: { en: `${origin}${path}?lang=en`, fr: `${origin}${path}?lang=fr` } } }));
}
