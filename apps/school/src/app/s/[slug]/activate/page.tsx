import { ActivationForm } from "./activation-form";

export default async function SchoolAdminActivationPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invite?: string }> }) {
  const { slug } = await params;
  const { invite = "" } = await searchParams;
  return <main className="login-body"><section className="login-panel"><div className="login-card"><div className="login-card-top"><a href="/" className="text-link">SoftTech Academy</a></div><ActivationForm tenantSlug={slug} token={invite} /></div></section></main>;
}
