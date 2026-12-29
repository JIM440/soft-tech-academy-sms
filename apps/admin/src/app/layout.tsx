import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
export const metadata: Metadata = { title: "Platform administration | SoftTech Academy", description: "Separate platform operations workspace", icons: { icon: "/icon.svg" } };
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage-grotesque", weight: ["600", "700", "800"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", weight: ["400", "500", "600", "700", "800"] });
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" className={`${bricolage.variable} ${figtree.variable}`}><body>{children}</body></html>; }
