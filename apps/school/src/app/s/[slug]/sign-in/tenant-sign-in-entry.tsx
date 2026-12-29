"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SignInForm } from "./sign-in-form";

type Institution = { slug: string; name: string; code: string; town: string; region: string };

export function TenantSignInEntry({ slug, marketingUrl, schoolUrl, institution, demoStart, activationComplete }: { slug: string; marketingUrl: string; schoolUrl: string; institution: Institution | null; demoStart: boolean; activationComplete: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "signed-out" | "unavailable">("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState("checking");
    void fetch("/api/session", { cache: "no-store" }).then(async (response) => {
      const result = await response.json().catch(() => ({})) as { tenantSlug?: string };
      if (cancelled) return;
      if (response.ok && result.tenantSlug) {
        router.replace(`/s/${encodeURIComponent(result.tenantSlug)}/dashboard`);
        return;
      }
      setState(response.status === 401 ? "signed-out" : "unavailable");
    }).catch(() => { if (!cancelled) setState("unavailable"); });
    return () => { cancelled = true; };
  }, [attempt, router]);

  if (state === "checking") return <main className="system-state-shell"><section className="system-state-card" role="status" aria-live="polite"><span className="system-state-kicker">SOFTTECH ACADEMY</span><h1>Checking your school session…</h1><p className="system-state-copy">We’ll open your workspace if you’re already signed in.</p><span className="system-state-loader" aria-hidden="true" /></section></main>;
  if (state === "unavailable") return <main className="system-state-shell"><section className="system-state-card system-state-load-error" role="alert"><span className="system-state-kicker">SOFTTECH ACADEMY</span><h1>We couldn’t check your session.</h1><p className="system-state-copy">Check your connection and try again. Your sign-in details have not been cleared.</p><div className="system-state-actions"><button className="system-state-primary" type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button><a className="system-state-secondary" href={marketingUrl}>Back to SoftTech Academy</a></div></section></main>;
  return <main className="login-body"><section className="login-image"><div><a className="ref-brand" href={marketingUrl}><img src="/logo-b.svg" alt="" /><span><strong>SoftTech SMS</strong><small>School Management System</small></span></a><div className="login-intro"><h1>Your institution. One platform.</h1><p>Secure access to academic records, results and financial tracking.</p></div></div><img src="/reference/school-image-placeholder.svg" className="hero-photo" alt="Illustration of a school campus" /></section><section className="login-panel"><SignInForm tenantSlug={slug} marketingUrl={marketingUrl} schoolUrl={schoolUrl} institution={institution} demoStart={demoStart} activationComplete={activationComplete} /></section></main>;
}
