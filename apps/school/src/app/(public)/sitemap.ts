import type { MetadataRoute } from "next";
const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm").replace(/\/+$/, "");
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    { path: "/en", en: "/en", fr: "/fr" },
    { path: "/fr", en: "/en", fr: "/fr" },
    ...["terms", "privacy", "data-deletion"].flatMap((page) => [
      { path: `/en/${page}`, en: `/en/${page}`, fr: `/fr/${page}` },
      { path: `/fr/${page}`, en: `/en/${page}`, fr: `/fr/${page}` },
    ]),
  ].map(({ path, en, fr }) => ({ url: `${origin}${path}`, alternates: { languages: { en: `${origin}${en}`, fr: `${origin}${fr}` } } }));
}
