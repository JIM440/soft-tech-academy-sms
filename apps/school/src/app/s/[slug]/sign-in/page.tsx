import { SignInForm } from "./sign-in-form";

type Institution = { slug: string; name: string; code: string; town: string; region: string };

export default async function SchoolSignInPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ demo?: string; activated?: string }> }) {
  const { slug } = await params;
  const search = await searchParams;
  const demoStart = search.demo === "1";
  const marketingUrl = process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000";
  const schoolUrl = process.env.NEXT_PUBLIC_SCHOOL_URL ?? "http://localhost:3001";
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  let institution: Institution | null = null;
  try {
    const response = await fetch(`${api}/v1/public/institutions?slug=${encodeURIComponent(slug)}&page=1&pageSize=1`, { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json() as { data: Institution[] };
      institution = payload.data.find((item) => item.slug === slug) ?? null;
    }
  } catch { institution = null; }
  return <main className="login-body">
    <section className="login-image"><div><a className="ref-brand" href={marketingUrl}><img src="/logo-b.svg" alt="" /><span><strong>SoftTech SMS</strong><small>School Management System</small></span></a><div className="login-intro"><h1>Your institution. One platform.</h1><p>Secure access to academic records, results and financial tracking.</p></div></div><img src="/reference/campus-3.jpg" className="hero-photo" alt="School campus" /></section>
    <section className="login-panel"><SignInForm tenantSlug={slug} marketingUrl={marketingUrl} schoolUrl={schoolUrl} institution={institution} demoStart={demoStart} activationComplete={search.activated === "1"} /></section>
  </main>;
}
