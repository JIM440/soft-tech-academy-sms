"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, ArrowLeft } from "lucide-react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="admin-state-shell">
    <section className="admin-state-card" aria-labelledby="error-title" role="alert">
      <Link className="admin-state-brand" href="/" aria-label="Platform administration home"><img src="/logo-b.svg" alt="SoftTech Academy" /><span><strong>SoftTech Academy</strong><small>Platform administration</small></span></Link>
      <span className="admin-state-icon is-error"><AlertTriangle size={23} /></span>
      <p className="admin-state-kicker">SOMETHING WENT WRONG</p>
      <h1 id="error-title">We couldn’t open this page.</h1>
      <p className="admin-state-copy">Try loading it again. If the problem continues, return to sign in.</p>
      <div className="admin-state-actions"><button className="admin-state-primary" onClick={retry}>Try again</button><Link className="admin-state-secondary" href="/"><ArrowLeft size={16} />Back to sign in</Link></div>
    </section>
  </main>;
}
