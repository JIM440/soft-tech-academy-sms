import { SignInForm } from "../s/[slug]/sign-in/sign-in-form";

export default function InstitutionSignInPage() {
  const marketingUrl = process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000";
  const schoolUrl = process.env.NEXT_PUBLIC_SCHOOL_URL ?? "http://localhost:3001";
  return <main className="login-body">
    <section className="login-image"><div><a className="ref-brand" href={marketingUrl}><img src="/logo-b.svg" alt="" /><span><strong>SoftTech SMS</strong><small>School Management System</small></span></a><div className="login-intro"><h1>Your institution. One platform.</h1><p>Secure access to academic records, results and financial tracking.</p></div></div><img src="/reference/campus-3.jpg" className="hero-photo" alt="School campus" /></section>
    <section className="login-panel"><SignInForm tenantSlug="" marketingUrl={marketingUrl} schoolUrl={schoolUrl} institution={null} demoStart={false} /></section>
  </main>;
}