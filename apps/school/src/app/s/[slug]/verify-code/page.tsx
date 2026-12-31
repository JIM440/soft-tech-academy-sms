import { PasswordRecoveryForm } from "../password-recovery-form";

export default async function VerifyPasswordCodePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  return <PasswordRecoveryForm tenantSlug={slug} step="verify" initialLanguage={search.lang} />;
}
