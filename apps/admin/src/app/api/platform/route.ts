import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "softtech_platform_access";
const resources: Record<string, string> = { overview: "overview", institutions: "institutions", students: "students", "resource-usage": "resource-usage", "institution-admin-invites": "institutions", offers: "offer-requests", "service-requests": "service-requests", "partnership-finance": "partnership-finance", "partnership-agreements": "partnership-finance", "platform-expenses": "partnership-finance", "finance-snapshots": "partnership-finance", "partner-distributions": "partnership-finance", activity: "activity", health: "health", "recovery-drills": "recovery-drills", "onboarding-tracks": "onboarding-tracks", "custom-services": "custom-services", agreements: "agreements", "agreement-download": "agreements", account: "me", operators: "operators", quotes: "quotes", subscriptions: "subscriptions", payments: "payments", "support-grants": "support-grants", "support-metadata": "support-grants", pricing: "pricing", refunds: "refunds", "website-content": "website-content", "website-media": "website-media", "website-content-revisions": "website-content" };
const partnershipSections: Record<string, string> = { "partnership-agreements": "agreements", "platform-expenses": "expenses", "finance-snapshots": "snapshots" };

async function forward(request: Request, method: "GET" | "POST" | "PATCH") {
  const jar = await cookies(); const token = jar.get(accessName)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
  const incoming = new URL(request.url); const rawResource = incoming.searchParams.get("resource") ?? ""; const resource = resources[rawResource];
  if (!resource) return NextResponse.json({ message: "Unknown platform resource." }, { status: 404 });
  const query = new URLSearchParams();
  for (const key of ["page", "pageSize", "query", "status", "type", "tenantId"]) { const value = incoming.searchParams.get(key); if (value) query.set(key, value); }
  let path = `${api}/v1/platform/${resource}${query.size ? `?${query.toString()}` : ""}`;
  let body: string | undefined;
  if (rawResource === "website-content-revisions" && method === "GET") {
    const id = incoming.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "Website content ID is required." }, { status: 400 });
    path = `${api}/v1/platform/website-content/${encodeURIComponent(id)}/revisions`;
  }
  if (incoming.searchParams.get("resource") === "support-metadata" && method === "GET") {
    const id = incoming.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "Support grant ID is required." }, { status: 400 });
    path = `${api}/v1/platform/support-grants/${encodeURIComponent(id)}/metadata`;
  }
  if (method === "GET" && rawResource === "partnership-finance") path = `${api}/v1/platform/partnership-finance`;
  if (method === "PATCH" || method === "POST") {
    const id = incoming.searchParams.get("id");
    if (method === "PATCH") {
      if (rawResource === "account") path = `${api}/v1/platform/me`;
      else if (!id) return NextResponse.json({ message: "Record ID is required." }, { status: 400 });
      else if (resource === "service-requests") { const tenantId = incoming.searchParams.get("tenantId"); if (!tenantId) return NextResponse.json({ message: "Institution ID is required." }, { status: 400 }); path = `${api}/v1/platform/service-requests/${encodeURIComponent(tenantId)}/${encodeURIComponent(id)}`; }
      else if (resource === "students") { const tenantId = incoming.searchParams.get("tenantId"); if (!tenantId) return NextResponse.json({ message: "Institution ID is required." }, { status: 400 }); path = `${api}/v1/platform/students/${encodeURIComponent(tenantId)}/${encodeURIComponent(id)}`; }
      else if (rawResource === "partner-distributions") path = `${api}/v1/platform/partnership-finance/distributions/${encodeURIComponent(id)}`;
      else if (partnershipSections[rawResource]) path = `${api}/v1/platform/partnership-finance/${partnershipSections[rawResource]}/${encodeURIComponent(id)}`;
      else if (rawResource === "onboarding-tracks") { const tenantId = incoming.searchParams.get("tenantId"); if (!tenantId) return NextResponse.json({ message: "Institution ID is required." }, { status: 400 }); path = `${api}/v1/platform/onboarding-tracks/${encodeURIComponent(tenantId)}`; }
      else if (resource === "offer-requests" || resource === "institutions" || resource === "operators" || resource === "quotes" || resource === "subscriptions" || resource === "payments" || resource === "support-grants" || resource === "pricing" || resource === "refunds" || resource === "website-content" || resource === "agreements" || resource === "custom-services") path = `${api}/v1/platform/${resource}/${encodeURIComponent(id)}`;
      else return NextResponse.json({ message: "This platform action is not available." }, { status: 405 });
    }
    if (method === "POST") {
      if (resource === "operators") path = `${api}/v1/platform/operators`;
      else if (incoming.searchParams.get("resource") === "institution-admin-invites" && id) path = `${api}/v1/platform/institutions/${encodeURIComponent(id)}/admin-invites`;
      else if (rawResource === "partner-distributions" && id) path = `${api}/v1/platform/partnership-finance/snapshots/${encodeURIComponent(id)}/distributions`;
      else if (partnershipSections[rawResource]) path = `${api}/v1/platform/partnership-finance/${partnershipSections[rawResource]}`;
      else if (rawResource === "agreement-download" && id) { const tenantId = incoming.searchParams.get("tenantId"); path = `${api}/v1/platform/agreements/${encodeURIComponent(id)}/download${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`; }
      else if (resource === "website-content" || resource === "recovery-drills" || resource === "custom-services" || resource === "agreements") path = `${api}/v1/platform/${resource}`;
      else if (["institutions", "quotes", "subscriptions", "payments", "support-grants", "pricing", "refunds"].includes(resource)) path = `${api}/v1/platform/${resource}`;
      else return NextResponse.json({ message: "This platform action is not available." }, { status: 405 });
    }
    try { body = JSON.stringify(await request.json()); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  }
  const upstream = await fetch(path, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body } : {}), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Platform service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({}));
  return NextResponse.json(result, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
}

export function GET(request: Request) { return forward(request, "GET"); }
export function PATCH(request: Request) { return forward(request, "PATCH"); }
export function POST(request: Request) { return forward(request, "POST"); }
