import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "SoftTech School Management System",
  slug: "academy-mobile",
  scheme: "academy",
  version: "0.1.0",
  orientation: "default",
  userInterfaceStyle: "light",
  ios: { supportsTablet: true, bundleIdentifier: "cm.softtech.academy" },
  android: { package: "cm.softtech.academy", edgeToEdgeEnabled: true },
  plugins: ["expo-router", "expo-secure-store", "expo-sqlite"],
  experiments: { typedRoutes: true },
  extra: { apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:4000/api" },
};
export default config;
