import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import { RegisterServiceWorker } from "./register-service-worker";

export const metadata: Metadata = { title: "SoftTech School Management System", description: "School workspace for SoftTech Academy", applicationName: "SoftTech School Management System", manifest: "/manifest.webmanifest", icons: { icon: "/icon.svg" }, appleWebApp: { capable: true, title: "SoftTech SMS" } };
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage-grotesque", weight: ["600", "700", "800"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", weight: ["400", "500", "600", "700", "800"] });
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}><body><RegisterServiceWorker />{children}</body></html>; }
