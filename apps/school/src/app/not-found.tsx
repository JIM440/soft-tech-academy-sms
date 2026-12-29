import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

export default function NotFound() {
  return <main className="system-state-shell">
    <section className="system-state-card" aria-labelledby="not-found-title">
      <Link className="system-state-brand" href="/" aria-label="SoftTech Academy home"><img src="/logo-b.svg" alt="SoftTech Academy" /></Link>
      <span className="system-state-icon"><SearchX size={25} /></span>
      <p className="system-state-kicker">PAGE NOT FOUND</p>
      <h1 id="not-found-title">We can’t find that page.</h1>
      <p className="system-state-copy">The address may be incorrect, or the page may have moved.</p>
      <div className="system-state-actions"><Link className="system-state-primary" href="/"><ArrowLeft size={17} />Back to home</Link><Link className="system-state-secondary" href="/sign-in">School sign in</Link></div>
    </section>
  </main>;
}
