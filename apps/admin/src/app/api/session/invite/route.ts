import { NextResponse } from "next/server";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000/api";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ message: "Invalid request." }, { status: 400 }); }
  const upstream = await fetch(`${api}/v1/auth/platform/invite/accept`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
  if (!upstream) return NextResponse.json({ message: "Platform invite service is unavailable." }, { status: 503 });
  const result = await upstream.json().catch(() => ({}));
  return NextResponse.json(result, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
}
