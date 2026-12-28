import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "academy_access";
const refreshName = "academy_refresh";
const sessionName = "academy_session";
const tenantName = "academy_tenant";
const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  const upstream = await fetch(`${api}/v1/auth/school/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Sign-in service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({})) as { accessToken?: string; refreshToken?: string; sessionId?: string; tenantSlug?: string; member?: unknown; message?: string };
  if (!upstream.ok || !result.accessToken || !result.refreshToken || !result.sessionId) return NextResponse.json({ message: result.message ?? "Institution or sign-in details could not be verified." }, { status: upstream.status || 401 });
  const jar = await cookies();
  jar.set(accessName, result.accessToken, { ...cookieOptions, maxAge: 600 });
  jar.set(refreshName, result.refreshToken, { ...cookieOptions, maxAge: 30 * 86400 });
  jar.set(sessionName, result.sessionId, { ...cookieOptions, maxAge: 30 * 86400 });
  jar.set(tenantName, result.tenantSlug ?? "", { ...cookieOptions, maxAge: 30 * 86400 });
  return NextResponse.json({ member: result.member }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const jar = await cookies();
  let accessToken = jar.get(accessName)?.value;
  const refreshToken = jar.get(refreshName)?.value;
  const sessionId = jar.get(sessionName)?.value;
  const tenantSlug = jar.get(tenantName)?.value;
  if (!accessToken) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
  let response = await fetch(`${api}/v1/auth/school/me`, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" }).catch(() => null);
  if (response?.status === 401 && refreshToken && sessionId) {
    const refreshed = await fetch(`${api}/v1/auth/school/refresh`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, sessionId, refreshToken }), cache: "no-store" }).catch(() => null);
    const tokens = await refreshed?.json().catch(() => null) as { accessToken?: string; refreshToken?: string; sessionId?: string; tenantSlug?: string } | null;
    if (refreshed?.ok && tokens?.accessToken && tokens.refreshToken && tokens.sessionId) {
      accessToken = tokens.accessToken;
      jar.set(accessName, tokens.accessToken, { ...cookieOptions, maxAge: 600 });
      jar.set(refreshName, tokens.refreshToken, { ...cookieOptions, maxAge: 30 * 86400 });
      jar.set(sessionName, tokens.sessionId, { ...cookieOptions, maxAge: 30 * 86400 });
      jar.set(tenantName, tokens.tenantSlug ?? tenantSlug ?? "", { ...cookieOptions, maxAge: 30 * 86400 });
      response = await fetch(`${api}/v1/auth/school/me`, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" }).catch(() => null);
    }
  }
  if (!response) return NextResponse.json({ message: "Account service is unavailable." }, { status: 503 });
  const body = await response.json().catch(() => ({}));
  return NextResponse.json(body, { status: response.status, headers: { "Cache-Control": "no-store" } });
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
  for (const name of [accessName, refreshName, sessionName, tenantName]) jar.delete(name);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store" } });
}
