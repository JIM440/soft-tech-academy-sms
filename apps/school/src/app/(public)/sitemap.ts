import type { MetadataRoute } from "next";
const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm").replace(/\/+$/, "");
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return ["/en", "/fr"].map((path) => ({ url: `${origin}${path}`, alternates: { languages: { en: `${origin}/en`, fr: `${origin}/fr` } } }));
}
