import { redirect } from "next/navigation";

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const locale = (await searchParams).lang === "fr" ? "fr" : "en";
  redirect(`/${locale}`);
}
