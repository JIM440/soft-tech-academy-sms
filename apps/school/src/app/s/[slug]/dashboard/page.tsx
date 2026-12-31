import { DashboardClient } from "./dashboard-client";

export default async function TenantDashboard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const marketingUrl = "/";
  return <DashboardClient slug={slug} marketingUrl={marketingUrl} />;
}
