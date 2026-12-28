import { clearSession, saveSession, type StoredSession } from "./storage/session";
import { Platform } from "react-native";

export const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === "web" ? "http://localhost:4000/api" : "http://10.0.2.2:4000/api");
type TokenResponse = { accessToken: string; refreshToken: string; sessionId: string; tenantId: string; tenantSlug: string };

export async function authenticatedFetch(path: string, current: StoredSession, init: RequestInit = {}) {
  let session = current;
  let response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${session.accessToken}` } });
  if (response.status !== 401) return { response, session };
  const refreshed = await fetch(`${apiBaseUrl}/v1/auth/school/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tenantSlug: session.tenantSlug, sessionId: session.sessionId, refreshToken: session.refreshToken }),
  });
  if (!refreshed.ok) { await clearSession(); return { response, session: null }; }
  const tokens = await refreshed.json() as TokenResponse;
  session = { ...session, sessionId: tokens.sessionId, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  await saveSession(session);
  response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${session.accessToken}` } });
  return { response, session };
}

export async function signOut(session: StoredSession) {
  try { await authenticatedFetch("/v1/auth/school/logout", session, { method: "POST" }); } finally { await clearSession(); }
}
