import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import { RegisterServiceWorker } from "./register-service-worker";
import QueryProvider from "./query-provider";

export const metadata: Metadata = { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://softtechacademy.cm"), title: "SoftTech Academy | School Management System", description: "A bilingual school management workspace for schools in Cameroon.", applicationName: "SoftTech School Management System", manifest: "/manifest.webmanifest", icons: { icon: "/icon.svg" }, appleWebApp: { capable: true, title: "SoftTech SMS" }, openGraph: { title: "SoftTech Academy School Management System", description: "A bilingual academic workspace for schools in Cameroon.", type: "website", siteName: "SoftTech Academy", images: [{ url: "/reference/softtech-educators-generated.png", width: 1672, height: 941, alt: "School staff reviewing work together in a bright school office" }] } };
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage-grotesque", weight: ["600", "700", "800"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", weight: ["400", "500", "600", "700", "800"] });
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}><body><QueryProvider><RegisterServiceWorker />{children}</QueryProvider></body></html>; }
