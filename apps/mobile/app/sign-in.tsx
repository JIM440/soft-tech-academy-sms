import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { colors, radius, space, type } from "@academy/design-tokens";
import { saveSession } from "../src/storage/session";
import { apiBaseUrl } from "../src/api";
import { useSession } from "../src/state/session";
import { BrandMark } from "../src/components/brand-mark";
import { fontFamily } from "../src/components/fonts";
import { canUseMobileWorkspace, webWorkspaceMessage } from "../src/mobile-access";

const schema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });
type Form = z.infer<typeof schema>;
type AuthResponse = { accessToken: string; refreshToken: string; sessionId: string; member: { fullName: string; email: string; role: string } };
const demoSchool = { slug: "mount-horizon-college", name: "Mount Horizon College" };
const demoRoles = [
  { key: "administrator", email: "administrator@softtech.local" },
  { key: "principal", email: "principal@softtech.local" },
  { key: "examOfficer", email: "exams@softtech.local" },
  { key: "teacher", email: "teacher@softtech.local" },
  { key: "bursar", email: "bursar@softtech.local" },
  { key: "parent", email: "parent@softtech.local" },
] as const;
type Institution = { id: string; slug: string; code: string; name: string; town: string; region: string };

export default function SignInScreen() {
  const params = useLocalSearchParams<{ slug: string; name: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const tablet = width >= 900;
  const setSession = useSession((state) => state.setSession);
  const [error, setError] = useState("");
  const [tenantSlug, setTenantSlug] = useState(params.slug ?? demoSchool.slug);
  const [institutionName, setInstitutionName] = useState(params.name || demoSchool.name);
  const [showPassword, setShowPassword] = useState(false);
  const [demoRole, setDemoRole] = useState<string | null>(null);
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderQuery, setFinderQuery] = useState("");
  const [finderTown, setFinderTown] = useState("");
  const [finderRegion, setFinderRegion] = useState("");
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [finderPage, setFinderPage] = useState(1);
  const [finderPages, setFinderPages] = useState(1);
  const [finderLoading, setFinderLoading] = useState(false);
  const [finderError, setFinderError] = useState("");
  const { control, handleSubmit, setValue, formState: { isSubmitting, errors: fieldErrors } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  useEffect(() => {
    if (!finderOpen) return;
    let cancelled = false;
    setFinderLoading(true);
    const timer = setTimeout(() => {
      const url = new URL(`${apiBaseUrl}/v1/public/institutions`);
      if (finderQuery.trim()) url.searchParams.set("query", finderQuery.trim());
      if (finderTown.trim()) url.searchParams.set("town", finderTown.trim());
      if (finderRegion) url.searchParams.set("region", finderRegion);
      url.searchParams.set("page", String(finderPage));
      url.searchParams.set("pageSize", "8");
      void fetch(url).then(async (response) => {
        if (!response.ok) throw new Error("Institution directory unavailable");
        return await response.json() as { data: Institution[]; pagination: { totalPages: number } };
      }).then((result) => { if (!cancelled) { setInstitutions(result.data); setFinderPages(Math.max(1, result.pagination.totalPages)); setFinderError(""); } }).catch(() => { if (!cancelled) setFinderError(t("network")); }).finally(() => { if (!cancelled) setFinderLoading(false); });
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [finderOpen, finderQuery, finderTown, finderRegion, finderPage, t]);

  function selectInstitution(item: Institution) {
    setTenantSlug(item.slug);
    setInstitutionName(item.name);
    setDemoRole(null);
    setFinderOpen(false);
    setError("");
  }

  async function submit(value: Form) {
    setError("");
    try {
      const response = await fetch(`${apiBaseUrl}/v1/auth/school/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, ...value }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { code?: string; message?: string } | null;
        throw new Error(result?.code === "WEB_ONLY_ACCOUNT" ? webWorkspaceMessage : t("invalid"));
      }
      const session = await response.json() as AuthResponse;
      if (!canUseMobileWorkspace(session.member.role)) {
        setError(webWorkspaceMessage);
        return;
      }
      await saveSession({ tenantSlug, sessionId: session.sessionId, accessToken: session.accessToken, refreshToken: session.refreshToken });
      setSession(tenantSlug, session.member);
      router.replace("/workspace");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("network"));
    }
  }

  function useDemoAccount(role: typeof demoRoles[number]) {
    setTenantSlug(demoSchool.slug);
    setInstitutionName(demoSchool.name);
    setValue("email", role.email, { shouldValidate: true });
    setValue("password", "SoftTechDemo2026!", { shouldValidate: true });
    setDemoRole(role.key);
    setError("");
  }

  return (
    <KeyboardAvoidingView style={styles.canvas} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.scrollContent, tablet && styles.scrollContentTablet]} keyboardShouldPersistTaps="handled">
        {tablet && (
          <View style={styles.tabletIntro}>
            <View style={styles.brandLine}><BrandMark size={44} /><View><Text style={styles.brand}>{t("brand")}</Text><Text style={styles.brandCaption}>School Management System</Text></View></View>
            <View style={styles.tabletCopy}>
              <Text style={styles.tabletEyebrow}>SOFTTECH ACADEMY</Text>
              <Text style={styles.tabletHeading}>{t("welcomeBack")}</Text>
              <Text style={styles.tabletSub}>{t("tabletSignInIntro")}</Text>
            </View>
            <Text style={styles.tabletFoot}>Simplifying institutional management.</Text>
          </View>
        )}

        <View style={[styles.formPane, tablet && styles.formPaneTablet]}>
          {!tablet && (
            <View style={styles.mobileTop}>
              <View style={styles.brandLine}><BrandMark size={40} /><View><Text style={styles.brand}>{t("brand")}</Text><Text style={styles.brandCaption}>School Management System</Text></View></View>
              <Pressable accessibilityRole="button" accessibilityLabel={t("changeLanguage")} onPress={() => void i18n.changeLanguage(i18n.language === "en" ? "fr" : "en")} style={styles.lang}><Text style={styles.langText}>{i18n.language.toUpperCase()}</Text></Pressable>
            </View>
          )}
          {tablet && <Pressable accessibilityRole="button" accessibilityLabel={t("changeLanguage")} onPress={() => void i18n.changeLanguage(i18n.language === "en" ? "fr" : "en")} style={styles.tabletLanguage}><Text style={styles.langText}>{t("changeLanguage")} · {i18n.language.toUpperCase()}</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹ {t("back")}</Text></Pressable>
          <Text style={[styles.heading, tablet && styles.headingTablet]}>{t("signIn")}</Text>
          <Text style={styles.school}>{institutionName}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t("chooseSchool")} onPress={() => { setFinderOpen(true); setFinderPage(1); }} style={styles.findInstitution}><Text style={styles.findInstitutionText}>⌕  {t("chooseSchool")}</Text><Text style={styles.findInstitutionArrow}>›</Text></Pressable>
          <Text style={styles.intro}>{t("intro")}</Text>

          <Text style={styles.label}>{t("email")}</Text>
          <Controller control={control} name="email" render={({ field: { value, onChange, onBlur } }) => <TextInput value={value} onChangeText={onChange} onBlur={onBlur} autoCapitalize="none" autoComplete="email" keyboardType="email-address" returnKeyType="next" style={[styles.input, fieldErrors.email && styles.inputError]} accessibilityLabel={t("email")} accessibilityHint={fieldErrors.email ? t("emailInvalid") : undefined} />} />
          {fieldErrors.email && <Text accessibilityRole="alert" style={styles.fieldError}>{t("emailInvalid")}</Text>}

          <Text style={styles.label}>{t("password")}</Text>
          <View style={styles.passwordWrap}>
            <Controller control={control} name="password" render={({ field: { value, onChange, onBlur } }) => <TextInput value={value} onChangeText={onChange} onBlur={onBlur} secureTextEntry={!showPassword} autoComplete="current-password" returnKeyType="done" onSubmitEditing={() => { void handleSubmit(submit)(); }} style={[styles.input, styles.passwordInput, fieldErrors.password && styles.inputError]} accessibilityLabel={t("password")} accessibilityHint={fieldErrors.password ? t("passwordRequired") : undefined} />} />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? t("hidePassword") : t("showPassword")} accessibilityState={{ selected: showPassword }} onPress={() => setShowPassword(!showPassword)} style={styles.passwordToggle}><Text style={styles.passwordToggleText}>{showPassword ? t("hide") : t("show")}</Text></Pressable>
          </View>
          {fieldErrors.password && <Text accessibilityRole="alert" style={styles.fieldError}>{t("passwordRequired")}</Text>}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }} onPress={() => { void handleSubmit(submit)(); }} disabled={isSubmitting} style={({ pressed }) => [styles.button, pressed && !isSubmitting && styles.pressed]}>
            {isSubmitting ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{t("signIn")}</Text>}
          </Pressable>

          <View style={styles.demoPanel}>
            <Text style={styles.demoTitle}>{t("demoAccess")}</Text>
            <Text style={styles.demoHint}>{t("demoHint")}</Text>
            <View style={[styles.demoGrid, tablet && styles.demoGridTablet]}>
              {demoRoles.map((role) => {
                const selected = demoRole === role.key;
                return <Pressable key={role.email} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => useDemoAccount(role)} style={[styles.demoOption, selected && styles.demoOptionSelected]}>
                  <Text style={[styles.demoRole, selected && styles.demoRoleSelected]}>{t(`demoRoles.${role.key}`)}</Text>
                  <Text style={styles.demoEmail}>{role.email}</Text>
                </Pressable>;
              })}
            </View>
            <Text style={styles.demoFoot}>{t("demoSchoolNote", { school: demoSchool.name })}</Text>
          </View>
        </View>
      </ScrollView>
      <Modal visible={finderOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setFinderOpen(false)}>
        <View style={styles.finderModal}>
          <View style={styles.finderHeader}><View><Text style={styles.finderTitle}>{t("chooseSchool")}</Text><Text style={styles.finderHint}>{t("finderHint")}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={t("back")} onPress={() => setFinderOpen(false)} style={styles.finderClose}><Text style={styles.finderCloseText}>×</Text></Pressable></View>
          <TextInput value={finderQuery} onChangeText={(value) => { setFinderQuery(value); setFinderPage(1); }} placeholder={t("searchLabel")} style={styles.input} accessibilityLabel={t("searchLabel")} />
          <View style={styles.filterFields}><TextInput value={finderTown} onChangeText={(value) => { setFinderTown(value); setFinderPage(1); }} placeholder={t("town")} style={[styles.input, styles.filterInput]} accessibilityLabel={t("town")} /><TextInput value={finderRegion} onChangeText={(value) => { setFinderRegion(value); setFinderPage(1); }} placeholder={t("region")} style={[styles.input, styles.filterInput]} accessibilityLabel={t("region")} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.finderResults}>{finderLoading ? <ActivityIndicator color={colors.forest} accessibilityLabel={t("loadingWorkspace")} /> : null}{finderError ? <Text accessibilityRole="alert" style={styles.error}>{finderError}</Text> : null}{!finderLoading && !finderError && institutions.length === 0 ? <Text style={styles.institutionEmpty}>{t("empty")}</Text> : null}{institutions.map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => selectInstitution(item)} style={styles.institutionOption}><View style={styles.institutionCrest}><BrandMark size={30} /></View><View style={styles.institutionCopy}><Text style={styles.institutionName}>{item.name}</Text><Text style={styles.institutionMeta}>{item.town} · {item.region} · {item.code}</Text></View><Text style={styles.finderCloseText}>›</Text></Pressable>)}</ScrollView>
          <View style={styles.finderPagination}><Pressable disabled={finderPage <= 1} accessibilityRole="button" accessibilityLabel={t("previousPage")} onPress={() => setFinderPage((value) => value - 1)} style={styles.pageButton}><Text style={styles.pageButtonText}>‹ {t("previous")}</Text></Pressable><Text style={styles.pageLabel}>{t("pageCount", { page: finderPage, total: finderPages })}</Text><Pressable disabled={finderPage >= finderPages} accessibilityRole="button" accessibilityLabel={t("nextPage")} onPress={() => setFinderPage((value) => value + 1)} style={styles.pageButton}><Text style={styles.pageButtonText}>{t("next")} ›</Text></Pressable></View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: colors.canvas },
  scrollContent: { flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center", padding: space.md },
  scrollContentTablet: { maxWidth: 1120, minHeight: "100%", flexDirection: "row", alignItems: "stretch", padding: space.xxl, gap: space.xxl },
  tabletIntro: { flex: 1, minWidth: 0, justifyContent: "space-between", padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.forest },
  tabletCopy: { maxWidth: 440 },
  tabletEyebrow: { fontFamily: fontFamily.bold, color: colors.yellow, fontSize: 12, fontWeight: "700", letterSpacing: 1.2 },
  tabletHeading: { fontFamily: fontFamily.display, marginTop: space.md, color: colors.surface, fontSize: 38, lineHeight: 46, fontWeight: "700" },
  tabletSub: { fontFamily: fontFamily.regular, marginTop: space.md, color: "#e3f1e9", fontSize: 16, lineHeight: 24 },
  tabletFoot: { fontFamily: fontFamily.medium, color: "#e3f1e9", fontSize: 13 },
  formPane: { flex: 1, paddingTop: space.sm },
  formPaneTablet: { flex: 1, maxWidth: 520, alignSelf: "center", justifyContent: "center", padding: space.lg },
  tabletLanguage: { minHeight: 44, alignSelf: "flex-end", justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md },
  mobileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  brand: { fontFamily: fontFamily.display, color: colors.forest, fontSize: 16, fontWeight: "700" },
  brandCaption: { fontFamily: fontFamily.regular, marginTop: 2, color: colors.muted, fontSize: 12 },
  lang: { minWidth: 48, minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  langText: { fontFamily: fontFamily.bold, color: colors.forest, fontWeight: "700" },
  back: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center", marginTop: space.md },
  backText: { fontFamily: fontFamily.bold, color: colors.forest, fontWeight: "700" },
  heading: { fontFamily: fontFamily.display, color: colors.ink, fontSize: type.pageTitle, fontWeight: "700" },
  headingTablet: { fontSize: 34 },
  school: { fontFamily: fontFamily.bold, marginTop: 5, color: colors.forest, fontWeight: "700" },
  findInstitution: { minHeight: 48, marginTop: space.md, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  findInstitutionText: { fontFamily: fontFamily.bold, color: colors.forest, fontWeight: "700" }, findInstitutionArrow: { fontSize: 22, color: colors.forest },
  finderModal: { flex: 1, padding: space.md, paddingTop: space.lg, backgroundColor: colors.canvas }, finderHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: space.md }, finderTitle: { fontFamily: fontFamily.display, fontSize: 24, fontWeight: "700", color: colors.ink }, finderHint: { fontFamily: fontFamily.regular, color: colors.muted, marginTop: 4 }, finderClose: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }, finderCloseText: { fontSize: 25, color: colors.forest }, filterFields: { flexDirection: "row", gap: 8, marginTop: 8 }, filterInput: { flex: 1, minWidth: 0 }, finderResults: { paddingVertical: space.md, gap: 8 }, institutionOption: { minHeight: 68, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 10 }, institutionCrest: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#edf5ef", alignItems: "center", justifyContent: "center" }, institutionCopy: { flex: 1 }, institutionName: { fontFamily: fontFamily.bold, color: colors.ink, fontWeight: "700" }, institutionMeta: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 12, marginTop: 3 }, institutionEmpty: { fontFamily: fontFamily.regular, padding: 16, textAlign: "center", color: colors.muted }, finderPagination: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line }, pageButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 7 }, pageButtonText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11 }, pageLabel: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 },
  intro: { fontFamily: fontFamily.regular, marginTop: space.sm, marginBottom: space.md, color: colors.muted, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: fontFamily.bold, marginTop: 10, marginBottom: 6, color: colors.ink, fontSize: 13, fontWeight: "700" },
  input: { fontFamily: fontFamily.regular, width: "100%", minHeight: 50, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.ink },
  inputError: { borderColor: colors.danger },
  fieldError: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.danger, fontSize: 13 },
  passwordWrap: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 68 },
  passwordToggle: { position: "absolute", right: 5, minWidth: 58, minHeight: 44, alignItems: "center", justifyContent: "center" },
  passwordToggleText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13, fontWeight: "700" },
  button: { minHeight: 50, marginTop: space.lg, borderRadius: radius.md, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.82 },
  buttonText: { fontFamily: fontFamily.extraBold, color: "white", fontWeight: "800" },
  error: { fontFamily: fontFamily.regular, marginTop: 12, padding: 12, borderRadius: radius.sm, backgroundColor: "#fff0ef", color: colors.danger, fontSize: 14 },
  demoPanel: { marginTop: space.lg, padding: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  demoTitle: { fontFamily: fontFamily.bold, color: colors.ink, fontWeight: "700" },
  demoHint: { fontFamily: fontFamily.regular, marginTop: 4, color: colors.muted, fontSize: 12 },
  demoGrid: { gap: 8, marginTop: 12 },
  demoGridTablet: { flexDirection: "row", flexWrap: "wrap" },
  demoOption: { minHeight: 48, minWidth: 132, flexGrow: 1, paddingHorizontal: 11, paddingVertical: 8, justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface },
  demoOptionSelected: { borderColor: colors.forest, backgroundColor: "#eef6f0" },
  demoRole: { fontFamily: fontFamily.bold, color: colors.ink, fontSize: 13, fontWeight: "700" },
  demoRoleSelected: { color: colors.forest },
  demoEmail: { fontFamily: fontFamily.regular, marginTop: 2, color: colors.muted, fontSize: 10 },
  demoFoot: { fontFamily: fontFamily.regular, marginTop: 9, color: colors.muted, fontSize: 11 },
});
