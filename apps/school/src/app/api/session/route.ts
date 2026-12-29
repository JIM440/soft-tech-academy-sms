import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "academy_access";
const refreshName = "academy_refresh";
const sessionName = "academy_session";
const tenantName = "academy_tenant";
const refreshMaxAge = 20 * 86400;
const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };

async function refreshCookies(jar: Awaited<ReturnType<typeof cookies>>, refreshToken: string, sessionId: string, tenantSlug: string) {
  const refreshed = await fetch(`${api}/v1/auth/school/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, sessionId, refreshToken }), cache: "no-store" }).catch(() => null);
  if (!refreshed) return { response: null, tenantSlug };
  const tokens = await refreshed.json().catch(() => null) as { accessToken?: string; refreshToken?: string; sessionId?: string; tenantSlug?: string } | null;
  if (refreshed.ok && tokens?.accessToken && tokens.refreshToken && tokens.sessionId) {
    jar.set(accessName, tokens.accessToken, { ...cookieOptions, maxAge: 600 });
    jar.set(refreshName, tokens.refreshToken, { ...cookieOptions, maxAge: refreshMaxAge });
    jar.set(sessionName, tokens.sessionId, { ...cookieOptions, maxAge: refreshMaxAge });
    jar.set(tenantName, tokens.tenantSlug ?? tenantSlug, { ...cookieOptions, maxAge: refreshMaxAge });
    return { response: await fetch(`${api}/v1/auth/school/me`, { headers: { authorization: `Bearer ${tokens.accessToken}` }, cache: "no-store" }).catch(() => null), tenantSlug: tokens.tenantSlug ?? tenantSlug };
  }
  return { response: refreshed, tenantSlug };
}

function clearSessionCookies(jar: Awaited<ReturnType<typeof cookies>>) {
  for (const name of [accessName, refreshName, sessionName, tenantName]) jar.delete(name);
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  const upstream = await fetch(`${api}/v1/auth/school/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Sign-in service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({})) as { accessToken?: string; refreshToken?: string; sessionId?: string; tenantSlug?: string; member?: unknown; message?: string };
  if (!upstream.ok || !result.accessToken || !result.refreshToken || !result.sessionId) return NextResponse.json({ message: result.message ?? "Institution or sign-in details could not be verified." }, { status: upstream.status || 401 });
  const jar = await cookies();
  jar.set(accessName, result.accessToken, { ...cookieOptions, maxAge: 600 });
  jar.set(refreshName, result.refreshToken, { ...cookieOptions, maxAge: refreshMaxAge });
  jar.set(sessionName, result.sessionId, { ...cookieOptions, maxAge: refreshMaxAge });
  jar.set(tenantName, result.tenantSlug ?? "", { ...cookieOptions, maxAge: refreshMaxAge });
  return NextResponse.json({ member: result.member }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const jar = await cookies();
  let accessToken = jar.get(accessName)?.value;
  const refreshToken = jar.get(refreshName)?.value;
  const sessionId = jar.get(sessionName)?.value;
  const tenantSlug = jar.get(tenantName)?.value;
  if (!accessToken && (!refreshToken || !sessionId || !tenantSlug)) {
    clearSessionCookies(jar);
    return NextResponse.json({ message: "Sign in required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  let response = accessToken ? await fetch(`${api}/v1/auth/school/me`, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" }).catch(() => null) : null;
  let activeTenantSlug = tenantSlug ?? "";
  if ((!accessToken || response?.status === 401) && refreshToken && sessionId && tenantSlug) {
    const refreshed = await refreshCookies(jar, refreshToken, sessionId, tenantSlug);
    response = refreshed.response;
    activeTenantSlug = refreshed.tenantSlug;
    if (response?.status === 401 || response?.status === 403) clearSessionCookies(jar);
  }
  if (!response) return NextResponse.json({ message: "Account service is unavailable." }, { status: 503 });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) clearSessionCookies(jar);
  return NextResponse.json(response.ok && typeof body === "object" && body !== null ? { ...body, tenantSlug: activeTenantSlug } : body, { status: response.status, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE() {
  const jar = await cookies();
  let token = jar.get(accessName)?.value;
  const refreshToken = jar.get(refreshName)?.value;
  const sessionId = jar.get(sessionName)?.value;
  const tenantSlug = jar.get(tenantName)?.value;
  if (token) {
    let response = await fetch(`${api}/v1/auth/school/logout`, { method: "POST", headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
    if (response?.status === 401 && refreshToken && sessionId && tenantSlug) {
      const refreshed = await fetch(`${api}/v1/auth/school/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, sessionId, refreshToken }), cache: "no-store" }).catch(() => null);
      const tokens = await refreshed?.json().catch(() => null) as { accessToken?: string } | null;
      token = tokens?.accessToken;
      if (refreshed?.ok && token) response = await fetch(`${api}/v1/auth/school/logout`, { method: "POST", headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
    }
  }
  clearSessionCookies(jar);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store" } });
}
