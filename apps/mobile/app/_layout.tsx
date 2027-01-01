import "../src/i18n";
import { Stack } from "expo-router";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { useAudioPlayer } from "expo-audio";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold } from "@expo-google-fonts/figtree";
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { initializeDatabase } from "../src/storage/database";
import { colors } from "@academy/design-tokens";
import { BrandMark } from "../src/components/brand-mark";

export default function RootLayout() {
  const successPlayer = useAudioPlayer(require("../assets/task-success.wav"));
  const [queryClient] = useState(() => new QueryClient({
    mutationCache: new MutationCache({ onSuccess: () => {
      successPlayer.volume = 0.35;
      void successPlayer.seekTo(0).then(() => successPlayer.play()).catch(() => undefined);
    } }),
    defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  }));
  const [fontsLoaded] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold });
  useEffect(() => {
    // Expo SQLite's web worker is single-writer per origin; the native app owns the offline store.
    if (Platform.OS !== "web") void initializeDatabase().catch((error) => console.error("Local database could not be initialized", error));
  }, []);
  if (!fontsLoaded) return <View style={loadingStyles.root} accessibilityRole="progressbar" accessibilityLabel="Loading SoftTech Academy"><View style={loadingStyles.brand}><BrandMark size={48} /><Text style={loadingStyles.name}>SoftTech Academy</Text></View><View style={loadingStyles.status}><ActivityIndicator size="small" color={colors.green} /><Text style={loadingStyles.message}>Loading...</Text></View></View>;
  return <QueryClientProvider client={queryClient}><SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}><Stack.Screen name="index" /><Stack.Screen name="sign-in" /><Stack.Screen name="forgot-password" /><Stack.Screen name="verify-code" /><Stack.Screen name="reset-password" /><Stack.Screen name="workspace" /></Stack></SafeAreaView></QueryClientProvider>;
}

const loadingStyles = StyleSheet.create({ root: { flex: 1, alignItems: "center", justifyContent: "center", gap: 28, backgroundColor: colors.canvas }, brand: { flexDirection: "row", alignItems: "center", gap: 12 }, name: { color: colors.forestDeep, fontSize: 19, fontWeight: "700" }, status: { flexDirection: "row", alignItems: "center", gap: 10 }, message: { color: colors.muted, fontSize: 14 } });
