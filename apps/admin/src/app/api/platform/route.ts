import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "softtech_platform_access";
const resources: Record<string, string> = { overview: "overview", institutions: "institutions", offers: "offer-requests", activity: "activity", health: "health" };

async function forward(request: Request, method: "GET" | "PATCH") {
  const jar = await cookies(); const token = jar.get(accessName)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
  const incoming = new URL(request.url); const resource = resources[incoming.searchParams.get("resource") ?? ""];
  if (!resource) return NextResponse.json({ message: "Unknown platform resource." }, { status: 404 });
  const query = new URLSearchParams();
  for (const key of ["page", "pageSize", "query", "status"]) { const value = incoming.searchParams.get(key); if (value) query.set(key, value); }
  let path = `${api}/v1/platform/${resource}${query.size ? `?${query.toString()}` : ""}`;
  let body: string | undefined;
  if (method === "PATCH") {
    if (resource !== "offer-requests") return NextResponse.json({ message: "This platform action is not available." }, { status: 405 });
    const id = incoming.searchParams.get("id"); if (!id) return NextResponse.json({ message: "Offer request ID is required." }, { status: 400 });
    path = `${api}/v1/platform/offer-requests/${encodeURIComponent(id)}`;
    try { body = JSON.stringify(await request.json()); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  }
  const upstream = await fetch(path, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body } : {}), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Platform service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({}));
  return NextResponse.json(result, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
}

export function GET(request: Request) { return forward(request, "GET"); }
export function PATCH(request: Request) { return forward(request, "PATCH"); }
