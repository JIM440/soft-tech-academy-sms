import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";
const accessName = "softtech_platform_access";
const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  const rememberMe = typeof body === "object" && body !== null && "rememberMe" in body && (body as { rememberMe?: unknown }).rememberMe === true;
  const upstream = await fetch(`${api}/v1/auth/platform/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Platform sign-in service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({})) as { accessToken?: string; expiresIn?: number; identity?: unknown; code?: string; message?: string; error?: { code?: string; message?: string } };
  if (!upstream.ok || !result.accessToken) return NextResponse.json({ code: result.code ?? result.error?.code, message: result.message ?? result.error?.message ?? "Platform sign-in details could not be verified." }, { status: upstream.status || 401 });
  const jar = await cookies();
  jar.set(accessName, result.accessToken, { ...cookieOptions, ...(rememberMe ? { maxAge: result.expiresIn ?? 30 * 24 * 60 * 60 } : {}) });
  return NextResponse.json({ identity: result.identity }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const jar = await cookies(); const token = jar.get(accessName)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required." }, { status: 401 });
  const upstream = await fetch(`${api}/v1/auth/platform/me`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Platform session service is unavailable." }, { status: 503 });
  if (upstream.status === 401 || upstream.status === 403) jar.delete(accessName);
  const body = await upstream.json().catch(() => ({}));
  return NextResponse.json(body, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE() {
  const jar = await cookies(); const token = jar.get(accessName)?.value;
  if (token) await fetch(`${api}/v1/auth/platform/logout`, { method: "POST", headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  jar.delete(accessName);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store" } });
}
