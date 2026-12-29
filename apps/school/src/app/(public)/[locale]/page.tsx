import { notFound } from "next/navigation";
import type { Metadata } from "next";
import HomePage from "../home-client";
import type { PublicLocale } from "../components";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm").replace(/\/+$/, "");
const pageCopy = {
  en: {
    title: "School Management Software for Cameroon | SoftTech Academy",
    description: "Manage student records, classes, marks, results, fees and school documents in one bilingual school management system.",
  },
  fr: {
    title: "Logiciel de gestion scolaire au Cameroun | SoftTech Academy",
    description: "Gérez les dossiers des élèves, les classes, les notes, les résultats, les frais et les documents dans une plateforme scolaire bilingue.",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: routeLocale } = await params;
  const locale: PublicLocale = routeLocale === "fr" ? "fr" : "en";
  const content = pageCopy[locale];
  const canonical = `/${locale}`;
  const languages = { en: `${siteUrl}/en`, fr: `${siteUrl}/fr`, "x-default": `${siteUrl}/en` };
  return {
    title: content.title,
    description: content.description,
    alternates: { canonical, languages },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    openGraph: {
      title: content.title,
      description: content.description,
      url: `${siteUrl}${canonical}`,
      siteName: "SoftTech Academy",
      locale: locale === "fr" ? "fr_CM" : "en_CM",
      alternateLocale: locale === "fr" ? ["en_CM"] : ["fr_CM"],
      type: "website",
      images: [{ url: "/reference/softtech-educators-generated.png", width: 1672, height: 941, alt: locale === "fr" ? "Une administratrice scolaire et un enseignant travaillent ensemble" : "A school administrator and teacher reviewing work together" }],
    },
    twitter: { card: "summary_large_image", title: content.title, description: content.description, images: ["/reference/softtech-educators-generated.png"] },
  };
}

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "fr" }];
}

export default async function LocalizedHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: segment } = await params;
  if (segment !== "en" && segment !== "fr") notFound();

  const locale: PublicLocale = segment;
  const previewEnabled = process.env.NODE_ENV === "development" && process.env.PUBLIC_CONTENT_PREVIEW === "true";
  if (!previewEnabled) return <HomePage initialLocale={locale}/>;
  const { publicPreviewContent } = await import("../preview-content");
  return <HomePage initialLocale={locale} previewContent={publicPreviewContent}/>;
}
