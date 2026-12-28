import "../src/i18n";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold } from "@expo-google-fonts/figtree";
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { initializeDatabase } from "../src/storage/database";
import { colors } from "@academy/design-tokens";

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold });
  useEffect(() => {
    // Expo SQLite's web worker is single-writer per origin; the native app owns the offline store.
    if (Platform.OS !== "web") void initializeDatabase().catch((error) => console.error("Local database could not be initialized", error));
  }, []);
  if (!fontsLoaded) return null;
  return <QueryClientProvider client={queryClient}><SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}><Stack.Screen name="index" /><Stack.Screen name="sign-in" /><Stack.Screen name="workspace" /></Stack></SafeAreaView></QueryClientProvider>;
}
