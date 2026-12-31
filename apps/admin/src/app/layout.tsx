import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import RegisterServiceWorker from "./register-service-worker";
import QueryProvider from "./query-provider";
import "./globals.css";
export const metadata: Metadata = { title: "Platform administration | SoftTech Academy", applicationName: "SoftTech Admin", description: "Separate platform operations workspace", manifest: "/manifest.webmanifest", icons: { icon: "/icon.svg", apple: "/icon.svg" }, appleWebApp: { capable: true, title: "SoftTech Admin", statusBarStyle: "default" } };
export const viewport: Viewport = { themeColor: "#087c5b", width: "device-width", initialScale: 1 };
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage-grotesque", weight: ["600", "700", "800"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", weight: ["400", "500", "600", "700", "800"] });
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}><body><QueryProvider><RegisterServiceWorker />{children}</QueryProvider></body></html>; }
