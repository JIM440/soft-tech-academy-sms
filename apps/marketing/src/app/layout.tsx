import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_MARKETING_URL ?? "https://softtechacademy.cm"),
  title: "SoftTech School Management System",
  description: "A bilingual academic workspace for schools in Cameroon. Manage classes, marks, results, and report cards with clarity.",
  applicationName: "SoftTech School Management System", icons: { icon: "/logo-b.svg" },
  openGraph: { title: "SoftTech Academy School Management System", description: "A bilingual academic workspace for schools in Cameroon.", type: "website", siteName: "SoftTech Academy", images: [{ url: "/reference/softtech-educators-generated.png", width: 1672, height: 941, alt: "School staff reviewing work together in a bright school office" }] },
};

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage-grotesque", weight: ["600", "700", "800"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", weight: ["400", "500", "600", "700", "800"] });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}><body>{children}</body></html>;
}
