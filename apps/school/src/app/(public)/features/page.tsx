import { redirect } from "next/navigation";

export default async function FeaturesPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  redirect(`/?lang=${locale}#school-gets`);
}
