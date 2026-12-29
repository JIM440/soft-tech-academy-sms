import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function NotFound() {
  return <main className="admin-state-shell">
    <section className="admin-state-card" aria-labelledby="not-found-title">
      <Link className="admin-state-brand" href="/" aria-label="Platform administration home"><img src="/logo-b.svg" alt="SoftTech Academy" /><span><strong>SoftTech Academy</strong><small>Platform administration</small></span></Link>
      <span className="admin-state-icon"><SearchX size={24} /></span>
      <p className="admin-state-kicker">PAGE NOT FOUND</p>
      <h1 id="not-found-title">This page isn’t available.</h1>
      <p className="admin-state-copy">Check the address or return to platform administration.</p>
      <Link className="admin-state-primary" href="/"><ArrowLeft size={17} />Back to admin sign in</Link>
    </section>
  </main>;
}
