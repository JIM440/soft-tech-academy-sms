import { redirect } from "next/navigation";

export default async function SolutionRedirect({ searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  redirect(`/features?lang=${locale}`);
}
