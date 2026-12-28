import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { features, publishedFeatureCopy } from "./content";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }): Promise<Metadata> {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  const title = locale === "fr" ? "Fonctionnalités | SoftTech Academy" : "Features | SoftTech Academy";
  const description = locale === "fr" ? "Découvrez les parcours scolaires actuellement connectés à SoftTech Academy." : "Explore the school workflows currently connected to SoftTech Academy.";
  return { title, description, alternates: { canonical: "/features", languages: { en: "/features?lang=en", fr: "/features?lang=fr" } }, openGraph: { title, description, type: "website", siteName: "SoftTech Academy", locale: locale === "fr" ? "fr_CM" : "en_CM" } };
}

export default async function FeaturesPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  const overrides = await publishedFeatureCopy();
  const visibleFeatures = features.filter((feature) => overrides === null || overrides.has(feature.slug)).map((feature) => ({ ...feature, ...(overrides?.get(feature.slug) ?? {}) }));
  const heading = locale === "fr" ? "Un espace scolaire, des outils reliés" : "One school workspace, connected tools";
  const intro = locale === "fr" ? "Découvrez les espaces actuellement connectés. Les limites de chaque parcours sont précisées." : "Explore the connected workspaces available today. Each page explains its current boundaries.";
  const groups = [...new Set(visibleFeatures.map((feature) => feature.category))];
  return <main className="public-page"><header className="public-page-header"><Link href={`/?lang=${locale}`}>← SoftTech Academy</Link><Link className="public-locale" href={`/features?lang=${locale === "en" ? "fr" : "en"}`}>{locale === "en" ? "Français" : "English"}</Link></header><section className="public-page-hero"><span className="public-kicker">{locale === "fr" ? "FONCTIONNALITÉS" : "FEATURES"}</span><h1>{heading}</h1><p>{intro}</p></section>{groups.map((category) => <section className="public-feature-group" key={category}><h2>{locale === "fr" ? ({ People: "Personnes", Academics: "Activités académiques", Families: "Familles" }[category] ?? category) : category}</h2><div className="public-feature-grid">{visibleFeatures.filter((item) => item.category === category).map((item) => <Link className="public-feature-card" href={`/features/${item.slug}?lang=${locale}`} key={item.slug}><span>{category}</span><h3>{item.title[locale]}</h3><p>{item.summary[locale]}</p><strong>{locale === "fr" ? "Découvrir" : "Explore feature"}<ArrowRight size={16}/></strong></Link>)}</div></section>)}<section className="public-feature-group"><h2>{locale === "fr" ? "Selon votre établissement" : "By school type"}</h2><div className="public-feature-grid">{["primary-schools", "secondary-schools"].map((slug) => <Link className="public-feature-card" href={`/solutions/${slug}?lang=${locale}`} key={slug}><span>SOLUTION</span><h3>{locale === "fr" ? (slug === "primary-schools" ? "Écoles primaires" : "Établissements secondaires") : (slug === "primary-schools" ? "Primary schools" : "Secondary schools")}</h3><p>{locale === "fr" ? "Voir les parcours pertinents et leurs limites actuelles." : "See the relevant workflows and their current boundaries."}</p><strong>{locale === "fr" ? "Voir la solution" : "View solution"}<ArrowRight size={16}/></strong></Link>)}</div></section><footer className="public-page-cta"><h2>{locale === "fr" ? "Parlons de votre établissement" : "Talk through your school’s needs"}</h2><Link className="button" href={`/?lang=${locale}#contact`}>{locale === "fr" ? "Demander une offre" : "Request an offer"}<ArrowRight size={17}/></Link></footer></main>;
}
