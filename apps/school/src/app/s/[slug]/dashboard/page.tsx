import { DashboardClient } from "./dashboard-client";

export default async function TenantDashboard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const marketingUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "/";
  return <DashboardClient slug={slug} marketingUrl={marketingUrl} />;
}
