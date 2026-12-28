import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "softtech_platform_access";
const resources: Record<string, string> = { overview: "overview", institutions: "institutions", offers: "offer-requests", activity: "activity", health: "health", operators: "operators", "operator-invites": "operator-invites", quotes: "quotes", subscriptions: "subscriptions", payments: "payments", "support-grants": "support-grants", "support-metadata": "support-grants", pricing: "pricing", refunds: "refunds", "website-content": "website-content" };

async function forward(request: Request, method: "GET" | "POST" | "PATCH") {
  const jar = await cookies(); const token = jar.get(accessName)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
  const incoming = new URL(request.url); const resource = resources[incoming.searchParams.get("resource") ?? ""];
  if (!resource) return NextResponse.json({ message: "Unknown platform resource." }, { status: 404 });
  const query = new URLSearchParams();
  for (const key of ["page", "pageSize", "query", "status", "type"]) { const value = incoming.searchParams.get(key); if (value) query.set(key, value); }
  let path = `${api}/v1/platform/${resource}${query.size ? `?${query.toString()}` : ""}`;
  let body: string | undefined;
  if (incoming.searchParams.get("resource") === "support-metadata" && method === "GET") {
    const id = incoming.searchParams.get("id");
    if (!id) return NextResponse.json({ message: "Support grant ID is required." }, { status: 400 });
    path = `${api}/v1/platform/support-grants/${encodeURIComponent(id)}/metadata`;
  }
  if (method === "PATCH" || method === "POST") {
    const id = incoming.searchParams.get("id");
    if (method === "PATCH") {
      if (!id) return NextResponse.json({ message: "Record ID is required." }, { status: 400 });
      if (resource === "offer-requests" || resource === "institutions" || resource === "operators" || resource === "quotes" || resource === "subscriptions" || resource === "payments" || resource === "support-grants" || resource === "pricing" || resource === "refunds" || resource === "website-content") path = `${api}/v1/platform/${resource}/${encodeURIComponent(id)}`;
      else if (resource === "operator-invites") path = `${api}/v1/platform/operator-invites/${encodeURIComponent(id)}`;
      else return NextResponse.json({ message: "This platform action is not available." }, { status: 405 });
    }
    if (method === "POST") {
      if (resource === "operators") path = `${api}/v1/platform/operators/invites`;
      else if (resource === "website-content") path = `${api}/v1/platform/website-content`;
      else if (["quotes", "subscriptions", "payments", "support-grants", "pricing", "refunds"].includes(resource)) path = `${api}/v1/platform/${resource}`;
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
