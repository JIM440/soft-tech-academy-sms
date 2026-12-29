import { redirect } from "next/navigation";

export default async function FeatureDetailRedirect({ searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  redirect(`/?lang=${locale}#school-gets`);
}
