import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const names = { access: "academy_access", refresh: "academy_refresh", session: "academy_session", tenant: "academy_tenant" };
const options = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };

async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const upstreamPath = path.join("/");
  if (!/^(v1\/mobile\/(overview|students|staff|classes|assignments|results|children)(\/[^/]+(\/transfer|\/status|\/roster)?)?|v1\/mobile\/assessments\/[0-9a-f-]+\/roster|v1\/mobile\/marks(\/sync)?|v1\/mobile\/staff\/invite|v1\/results\/options|v1\/results\/runs|v1\/results\/[0-9a-f-]+\/(submit|review|return|approve|publish|reopen)|v1\/reports\/(templates|preview|issue|issuances)|v1\/reports\/issuances\/[0-9a-f-]+\/download|v1\/reports\/templates|v1\/institution-exports(\/[0-9a-f-]+\/download)?|v1\/academic\/sections(\/[0-9a-f-]+\/(assign|review-configuration|structure|classes|years|subjects|periods|offerings|assessments|comments|grading-policies))?|v1\/school-workspace\/(profile|audit|fees|fees\/accounts|fees\/accounts\/[0-9a-f-]+\/payments|fees\/payments\/[0-9a-f-]+\/reverse|requests|requests\/[0-9a-f-]+|documents|documents\/[0-9a-f-]+\/(download|delete)|agreements|agreements\/[0-9a-f-]+\/(respond|download)))$/i.test(upstreamPath)) {
    return NextResponse.json({ code: "ROUTE_NOT_ALLOWED", message: "This school API route is not available." }, { status: 404 });
  }
  const jar = await cookies();
  let token = jar.get(names.access)?.value;
  const refreshToken = jar.get(names.refresh)?.value;
  const sessionId = jar.get(names.session)?.value;
  const tenantSlug = jar.get(names.tenant)?.value;
  if (!token) return NextResponse.json({ code: "AUTH_REQUIRED" }, { status: 401 });
  const url = new URL(`${api}/${upstreamPath}`);
  url.search = new URL(request.url).search;
  const requestBody = request.method !== "GET" ? await request.arrayBuffer() : undefined;
  const send = (value: string) => fetch(url, { method: request.method, headers: { authorization: `Bearer ${value}`, ...(request.headers.get("content-type") ? { "content-type": request.headers.get("content-type")! } : {}) }, ...(requestBody ? { body: requestBody } : {}), cache: "no-store" });
  let response = await send(token).catch(() => null);
  if (response?.status === 401 && refreshToken && sessionId && tenantSlug) {
    const refreshed = await fetch(`${api}/v1/auth/school/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, sessionId, refreshToken }), cache: "no-store" }).catch(() => null);
    const tokens = await refreshed?.json().catch(() => null) as { accessToken?: string; refreshToken?: string; sessionId?: string; tenantSlug?: string } | null;
    if (refreshed?.ok && tokens?.accessToken && tokens.refreshToken && tokens.sessionId) {
      token = tokens.accessToken;
      jar.set(names.access, token, { ...options, maxAge: 600 });
      jar.set(names.refresh, tokens.refreshToken, { ...options, maxAge: 30 * 86400 });
      jar.set(names.session, tokens.sessionId, { ...options, maxAge: 30 * 86400 });
      jar.set(names.tenant, tokens.tenantSlug ?? tenantSlug, { ...options, maxAge: 30 * 86400 });
      response = await send(token).catch(() => null);
    }
  }
  if (!response) return NextResponse.json({ code: "API_UNAVAILABLE", message: "The school service is unavailable." }, { status: 503 });
  const responseBody = await response.text();
  return new NextResponse(responseBody, { status: response.status, headers: { "content-type": response.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
