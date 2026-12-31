import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { LegalPage } from "../../legal-pages";
import type { PublicLocale } from "../../components";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; legal: string }> }): Promise<Metadata> {
  const { locale, legal } = await params;
  if ((locale !== "en" && locale !== "fr") || (legal !== "terms" && legal !== "privacy" && legal !== "data-deletion")) return {};
  const french = locale === "fr";
  const title = legal === "terms" ? (french ? "Conditions d’utilisation | SoftTech Academy" : "Terms of Service | SoftTech Academy") : legal === "privacy" ? (french ? "Politique de confidentialité | SoftTech Academy" : "Privacy Policy | SoftTech Academy") : (french ? "Suppression des données | SoftTech Academy" : "Data Deletion Request | SoftTech Academy");
  return { title, alternates: { canonical: `/${locale}/${legal}`, languages: { en: `/en/${legal}`, fr: `/fr/${legal}` } }, robots: { index: true, follow: true } };
}

export function generateStaticParams() { return ["en", "fr"].flatMap((locale) => ["terms", "privacy", "data-deletion"].map((legal) => ({ locale, legal }))); }

export default async function LegalRoute({ params }: { params: Promise<{ locale: string; legal: string }> }) {
  const { locale, legal } = await params;
  if ((locale !== "en" && locale !== "fr") || (legal !== "terms" && legal !== "privacy" && legal !== "data-deletion")) notFound();
  return <LegalPage locale={locale as PublicLocale} kind={legal as "terms" | "privacy" | "data-deletion"}/>;
}
