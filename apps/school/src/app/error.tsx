"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, ArrowLeft } from "lucide-react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="system-state-shell">
    <section className="system-state-card" aria-labelledby="error-title" role="alert">
      <Link className="system-state-brand" href="/" aria-label="SoftTech Academy home"><img src="/logo-b.svg" alt="SoftTech Academy" /></Link>
      <span className="system-state-icon is-error"><AlertTriangle size={24} /></span>
      <p className="system-state-kicker">SOMETHING WENT WRONG</p>
      <h1 id="error-title">We couldn’t open this page.</h1>
      <p className="system-state-copy">Your work is still safe. Try loading the page again.</p>
      <div className="system-state-actions"><button className="system-state-primary" onClick={retry}>Try again</button><Link className="system-state-secondary" href="/"><ArrowLeft size={16} />Back to home</Link></div>
    </section>
  </main>;
}
