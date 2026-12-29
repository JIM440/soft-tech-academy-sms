import type { ExpoConfig } from "expo/config";

const production = process.env.EAS_BUILD_PROFILE === "production";
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() || (production ? "" : "http://10.0.2.2:4000/api");
const siteUrl = process.env.EXPO_PUBLIC_SITE_URL?.trim() || "";
const privacyUrl = process.env.EXPO_PUBLIC_PRIVACY_URL?.trim() || "";
const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim() || "";
if (production) {
  if (!apiUrl || !siteUrl || !privacyUrl || !supportEmail) throw new Error("Production mobile builds require EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SITE_URL, EXPO_PUBLIC_PRIVACY_URL, and EXPO_PUBLIC_SUPPORT_EMAIL.");
  for (const [name, value] of [["EXPO_PUBLIC_API_URL", apiUrl], ["EXPO_PUBLIC_SITE_URL", siteUrl], ["EXPO_PUBLIC_PRIVACY_URL", privacyUrl]] as const) {
    let parsed: URL;
    try { parsed = new URL(value); } catch { throw new Error(`${name} must be an absolute HTTPS URL for a production mobile build.`); }
    if (parsed.protocol !== "https:" || ["localhost", "127.0.0.1", "10.0.2.2"].includes(parsed.hostname)) throw new Error(`${name} must use a public HTTPS host for a production mobile build.`);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) throw new Error("EXPO_PUBLIC_SUPPORT_EMAIL must be a valid public support email address.");
}

const config: ExpoConfig = {
  name: "SoftTech School Management System",
  slug: "academy-mobile",
  scheme: "academy",
  version: "0.1.0",
  orientation: "default",
  icon: "./assets/icon.png",
  web: { favicon: "./assets/icon.png" },
  userInterfaceStyle: "light",
  ios: { supportsTablet: true, bundleIdentifier: "cm.softtech.academy" },
  android: { package: "cm.softtech.academy", edgeToEdgeEnabled: true },
  plugins: ["expo-router", "expo-secure-store", ["expo-sqlite", { useSQLCipher: true }]],
  experiments: { typedRoutes: true },
  extra: { apiUrl, siteUrl, privacyUrl, supportEmail },
};
export default config;
