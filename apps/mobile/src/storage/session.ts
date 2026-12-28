import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const key = "academy-session-v1";
export type StoredSession = { tenantSlug: string; sessionId: string; accessToken: string; refreshToken: string };
let volatileSession: string | null = null;

function webStorage() {
  return Platform.OS === "web" && typeof window !== "undefined" ? window.sessionStorage : null;
}

export async function saveSession(session: StoredSession) {
  const raw = JSON.stringify(session);
  const browserStorage = webStorage();
  if (browserStorage) {
    browserStorage.setItem(key, raw);
    return;
  }
  if (await SecureStore.isAvailableAsync()) {
    try {
      await SecureStore.setItemAsync(key, raw);
      volatileSession = null;
      return;
    } catch (error) {
      if (!(error instanceof TypeError) || !String(error).includes("setValueWithKeyAsync")) throw error;
    }
  }
  // Some Expo Go/dev-client binaries do not include the SecureStore native bridge.
  // Keep this session for the current app process so sign-in can still complete.
  volatileSession = raw;
}
export async function readSession(): Promise<StoredSession | null> {
  const browserStorage = webStorage();
  let raw: string | null;
  if (browserStorage) raw = browserStorage.getItem(key);
  else if (await SecureStore.isAvailableAsync()) {
    try { raw = await SecureStore.getItemAsync(key); }
    catch (error) {
      if (!(error instanceof TypeError) || !String(error).includes("getValueWithKeyAsync")) throw error;
      raw = volatileSession;
    }
  } else raw = volatileSession;
  if (!raw) return null;
  try { return JSON.parse(raw) as StoredSession; } catch { await clearSession(); return null; }
}
export async function clearSession() {
  const browserStorage = webStorage();
  if (browserStorage) browserStorage.removeItem(key);
  else if (await SecureStore.isAvailableAsync()) {
    try { await SecureStore.deleteItemAsync(key); }
    catch (error) {
      if (!(error instanceof TypeError) || !String(error).includes("deleteValueWithKeyAsync")) throw error;
    }
  }
  volatileSession = null;
}
