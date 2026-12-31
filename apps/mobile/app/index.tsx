import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { colors, radius, space, type } from "@academy/design-tokens";
import { readSession } from "../src/storage/session";
import { apiBaseUrl, authenticatedFetch } from "../src/api";
import { useSession } from "../src/state/session";
import { BrandMark } from "../src/components/brand-mark";
import { fontFamily } from "../src/components/fonts";
import { useQuery } from "@tanstack/react-query";

type Institution = { id: string; code: string; slug: string; name: string; town: string; region: string };
type DirectoryResponse = { data: Institution[]; pagination: { page: number; totalPages: number; total: number } };
const PAGE_SIZE = 8;

export default function InstitutionFinder() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const compact = width <= 360;
  const tablet = width >= 760;
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [settledQuery, setSettledQuery] = useState("");
  const setSession = useSession((state) => state.setSession);

  useEffect(() => {
    const timer = setTimeout(() => { setSettledQuery(query.trim()); setPage(1); }, 320);
    return () => clearTimeout(timer);
  }, [query]);

  const directoryQuery = useQuery({
    queryKey: ["mobile-institution-directory", settledQuery, page],
    queryFn: async () => {
      const url = new URL(`${apiBaseUrl}/v1/public/institutions`);
      if (settledQuery) url.searchParams.set("query", settledQuery);
      url.searchParams.set("page", String(page));
      url.searchParams.set("pageSize", String(PAGE_SIZE));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Directory unavailable");
      return await response.json() as DirectoryResponse;
    },
    staleTime: 20_000,
    retry: 1,
  });
  const items = directoryQuery.data?.data ?? [];
  const totalPages = Math.max(directoryQuery.data?.pagination.totalPages ?? 1, 1);
  const total = directoryQuery.data?.pagination.total ?? 0;
  useEffect(() => {
    void readSession().then(async (saved) => {
      if (!saved) { router.replace("/sign-in"); return; }
      const { response } = await authenticatedFetch("/v1/auth/school/me", saved);
      if (!response.ok) return;
      const result = await response.json() as { data: { fullName: string; email: string; role: string } };
      setSession(saved.tenantSlug, result.data);
      router.replace("/workspace");
    }).catch(() => undefined);
  }, [router, setSession]);

  function changeLanguage() {
    void i18n.changeLanguage(i18n.language === "en" ? "fr" : "en");
  }

  return (
    <View style={styles.canvas}>
      <View style={[styles.screen, tablet && styles.screenTablet]}>
        <View style={styles.top}>
          <View style={styles.brandBlock}>
            <View style={styles.brandLine}>
              <BrandMark size={40} />
              <View>
                <Text style={styles.brand}>{t("brand")}</Text>
                <Text style={styles.brandCaption}>School Management System</Text>
              </View>
            </View>
            <Text style={[styles.subtitle, tablet && styles.subtitleTablet]}>{t("intro")}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("changeLanguage")} onPress={changeLanguage} style={styles.lang}>
            <Text style={styles.langText}>{i18n.language.toUpperCase()}</Text>
          </Pressable>
        </View>

        <Text style={[styles.heading, tablet && styles.headingTablet]}>{t("chooseSchool")}</Text>
        <View style={[styles.searchRow, compact && styles.searchRowCompact]}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => { setSettledQuery(query.trim()); setPage(1); }}
            placeholder={t("searchLabel")}
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={styles.input}
            accessibilityLabel={t("searchLabel")}
          />
          <Pressable accessibilityRole="button" onPress={() => { setSettledQuery(query.trim()); setPage(1); }} style={[styles.searchButton, compact && styles.searchButtonCompact]}>
            <Text style={styles.searchText}>{t("search")}</Text>
          </Pressable>
        </View>

        {directoryQuery.isPending ? (
          <View style={styles.state}><ActivityIndicator color={colors.forest} /><Text style={styles.stateText}>{t("search")}…</Text></View>
        ) : directoryQuery.isError ? (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.errorText}>{t("network")}</Text>
            <Pressable accessibilityRole="button" onPress={() => void directoryQuery.refetch()} style={styles.retry}><Text style={styles.retryText}>{t("retry")}</Text></Pressable>
          </View>
        ) : items.length === 0 ? (
          <Text style={styles.stateText}>{t("empty")}</Text>
        ) : (
          <FlatList
            key={tablet ? "tablet-grid" : "phone-list"}
            data={items}
            keyExtractor={(item) => item.id}
            numColumns={tablet ? 2 : 1}
            columnWrapperStyle={tablet ? styles.gridRow : undefined}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${item.town}, ${item.code}`}
                onPress={() => router.push({ pathname: "/sign-in", params: { slug: item.slug, name: item.name } })}
                style={({ pressed }) => [styles.row, tablet && styles.rowTablet, pressed && styles.pressed]}
              >
                <View style={styles.schoolMark}><Text style={styles.schoolMarkText}>{item.name.slice(0, 1).toUpperCase()}</Text></View>
                <View style={styles.rowText}>
                  <Text style={styles.schoolName}>{item.name}</Text>
                  <Text style={styles.location}>{item.town}, {item.region} · {item.code}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            )}
            ListFooterComponent={(
              <View style={[styles.pager, tablet && styles.pagerTablet]}>
                <Text style={styles.pageLabel}>{t("resultsCount", { count: total })} · {t("pageCount", { page, total: totalPages })}</Text>
                <View style={styles.pageActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("previousPage")} accessibilityState={{ disabled: page <= 1 }} disabled={page <= 1 || directoryQuery.isFetching} onPress={() => setPage((value) => Math.max(1, value - 1))} style={[styles.pageButton, (page <= 1 || directoryQuery.isFetching) && styles.pageButtonDisabled]}>
                    <Text style={styles.pageButtonText}>‹</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("nextPage")} accessibilityState={{ disabled: page >= totalPages }} disabled={page >= totalPages || directoryQuery.isFetching} onPress={() => setPage((value) => value + 1)} style={[styles.pageButton, (page >= totalPages || directoryQuery.isFetching) && styles.pageButtonDisabled]}>
                    <Text style={styles.pageButtonText}>›</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: colors.canvas },
  screen: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: space.md, paddingTop: space.md },
  screenTablet: { maxWidth: 1080, paddingHorizontal: space.xxl, paddingTop: space.xl },
  top: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space.md },
  brandBlock: { flex: 1 },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  brand: { fontFamily: fontFamily.display, color: colors.forest, fontSize: 16, fontWeight: "700" },
  brandCaption: { fontFamily: fontFamily.regular, marginTop: 2, color: colors.muted, fontSize: 12 },
  subtitle: { fontFamily: fontFamily.regular, maxWidth: 500, marginTop: 7, color: colors.muted, fontSize: 14 },
  subtitleTablet: { maxWidth: 700 },
  heading: { fontFamily: fontFamily.display, marginTop: space.xl, marginBottom: space.md, color: colors.ink, fontSize: type.pageTitle, fontWeight: "700", letterSpacing: -0.7 },
  headingTablet: { marginTop: space.xxl, fontSize: 32 },
  lang: { minWidth: 48, minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  langText: { fontFamily: fontFamily.extraBold, color: colors.forest, fontWeight: "800" },
  searchRow: { flexDirection: "row", gap: 8, maxWidth: 680 },
  searchRowCompact: { flexDirection: "column" },
  input: { fontFamily: fontFamily.regular, flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.ink, borderWidth: 1, borderColor: colors.line },
  searchButton: { flexShrink: 0, minHeight: 50, minWidth: 88, paddingHorizontal: 17, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.forest },
  searchButtonCompact: { width: "100%" },
  searchText: { fontFamily: fontFamily.bold, color: "white", fontWeight: "700" },
  list: { paddingVertical: 14, gap: 10 },
  gridRow: { gap: 12 },
  row: { minHeight: 72, flex: 1, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  rowTablet: { minHeight: 84, paddingHorizontal: 16 },
  pressed: { backgroundColor: "#f3f8f4" },
  schoolMark: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#eaf4ea" },
  schoolMarkText: { fontFamily: fontFamily.extraBold, color: colors.forest, fontWeight: "800", fontSize: 18 },
  rowText: { flex: 1, minWidth: 0 },
  schoolName: { fontFamily: fontFamily.bold, color: colors.ink, fontWeight: "700" },
  location: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 12, marginTop: 3 },
  chevron: { fontFamily: fontFamily.regular, color: colors.forest, fontSize: 28, paddingHorizontal: 7 },
  pager: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: colors.line },
  pagerTablet: { maxWidth: 680 },
  pageLabel: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 13 },
  pageActions: { flexDirection: "row", gap: 8 },
  pageButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  pageButtonDisabled: { opacity: 0.45 },
  pageButtonText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 22, fontWeight: "700" },
  state: { flexDirection: "row", alignItems: "center", gap: 9, padding: space.lg },
  stateText: { fontFamily: fontFamily.regular, marginTop: space.lg, color: colors.muted, fontSize: 14 },
  errorBox: { marginTop: space.lg, gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: "#fff0ef" },
  errorText: { fontFamily: fontFamily.regular, color: colors.danger, fontSize: 14 },
  retry: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.surface },
  retryText: { fontFamily: fontFamily.bold, color: colors.forest, fontWeight: "700" },
});
