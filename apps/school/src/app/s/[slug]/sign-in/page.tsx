import { TenantSignInEntry } from "./tenant-sign-in-entry";

type Institution = { slug: string; name: string; code: string; town: string; region: string };

export default async function SchoolSignInPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ demo?: string; activated?: string }> }) {
  const { slug } = await params;
  const search = await searchParams;
  const demoStart = search.demo === "1";
  // Keep navigation within this app's origin; public URLs are for metadata only.
  const marketingUrl = "/";
  const schoolUrl = "";
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  let institution: Institution | null = null;
  try {
    const response = await fetch(`${api}/v1/public/institutions?slug=${encodeURIComponent(slug)}&page=1&pageSize=1`, { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as { data: Institution[] };
      institution = payload.data.find((item) => item.slug === slug) ?? null;
    }
  } catch { institution = null; }
  return <TenantSignInEntry slug={slug} marketingUrl={marketingUrl} schoolUrl={schoolUrl} institution={institution} demoStart={demoStart} activationComplete={search.activated === "1"} />;
}
