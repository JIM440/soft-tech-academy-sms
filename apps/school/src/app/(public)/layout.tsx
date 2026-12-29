import "./marketing.css";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm").replace(/\/+$/, "");
const websiteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "SoftTech Academy",
      url: siteUrl,
      logo: `${siteUrl}/logo-b.svg`,
      description: "A bilingual school management system for schools in Cameroon.",
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: "SoftTech Academy",
      url: siteUrl,
      inLanguage: ["en", "fr"],
      publisher: { "@id": `${siteUrl}/#organization` },
    },
  ],
};

export default function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData).replace(/</g, "\\u003c") }} />
    {children}
  </>;
}
