import { clearSession, saveSession, type StoredSession } from "./storage/session";
import { useSession } from "./state/session";
import { Platform } from "react-native";
import { refreshResponseEndsSession } from "./auth-policy";

export const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === "web" ? "http://localhost:4000/api" : "http://10.0.2.2:4000/api");
type TokenResponse = { accessToken: string; refreshToken: string; sessionId: string; tenantId: string; tenantSlug: string };
const refreshInFlight = new Map<string, Promise<StoredSession | null>>();

async function refreshSession(current: StoredSession) {
  const existing = refreshInFlight.get(current.sessionId);
  if (existing) return existing;
  const pending = (async () => {
    let refreshed: Response;
    try {
      refreshed = await fetch(`${apiBaseUrl}/v1/auth/school/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantSlug: current.tenantSlug, sessionId: current.sessionId, refreshToken: current.refreshToken }),
      });
    } catch {
      return current;
    }
    if (!refreshed.ok) {
      if (refreshResponseEndsSession(refreshed.status)) {
        await clearSession();
        useSession.getState().clear();
        if (typeof window !== "undefined") window.dispatchEvent(new Event("academy:session-expired"));
        return null;
      }
      return current;
    }
    const tokens = await refreshed.json().catch(() => null) as TokenResponse | null;
    if (!tokens?.accessToken || !tokens.refreshToken || !tokens.sessionId) return current;
    const session = { ...current, sessionId: tokens.sessionId, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, tenantSlug: tokens.tenantSlug || current.tenantSlug };
    await saveSession(session);
    return session;
  })();
  refreshInFlight.set(current.sessionId, pending);
  try { return await pending; }
  finally { if (refreshInFlight.get(current.sessionId) === pending) refreshInFlight.delete(current.sessionId); }
}

export async function authenticatedFetch(path: string, current: StoredSession, init: RequestInit = {}) {
  let session = current;
  let response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${session.accessToken}` } });
  if (response.status !== 401) return { response, session };
  const refreshedSession = await refreshSession(session);
  if (!refreshedSession) return { response, session: null };
  session = refreshedSession;
  response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${session.accessToken}` } });
  return { response, session };
}

export async function signOut(session: StoredSession) {
  try { await authenticatedFetch("/v1/auth/school/logout", session, { method: "POST" }); } finally { await clearSession(); }
}
