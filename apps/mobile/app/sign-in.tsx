import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Circle, Path, Svg } from "react-native-svg";
import { CAMEROON_LOCALITIES, CAMEROON_REGIONS, CAMEROON_SUBDIVISIONS, getCameroonRegionName, getCameroonSubdivisionName } from "@academy/domain-shared";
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
type Institution = { id: string; slug: string; code: string; name: string; town: string; region: string };
const signInRoles = ["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER", "TEACHER", "BURSAR", "PARENT"] as const;
const roleLabels: Record<(typeof signInRoles)[number], string> = { SCHOOL_ADMIN: "School administrator", PRINCIPAL: "Principal", EXAM_OFFICER: "Examination officer", TEACHER: "Teacher", BURSAR: "Bursar", PARENT: "Parent" };
export default function SignInScreen() {
  const params = useLocalSearchParams<{ slug: string; name: string }>();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const tablet = width >= 900;
  const setSession = useSession((state) => state.setSession);
  const [error, setError] = useState("");
  const [tenantSlug, setTenantSlug] = useState(params.slug ?? "");
  const [institutionName, setInstitutionName] = useState(params.name ?? "");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<(typeof signInRoles)[number] | "">("");
  const [roleOpen, setRoleOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "verify">("request");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderQuery, setFinderQuery] = useState("");
  const [finderTown, setFinderTown] = useState("");
  const [finderRegion, setFinderRegion] = useState("");
  const [finderSubdivision, setFinderSubdivision] = useState("");
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [finderPage, setFinderPage] = useState(1);
  const [finderPages, setFinderPages] = useState(1);
  const [finderLoading, setFinderLoading] = useState(false);
  const [finderError, setFinderError] = useState("");
  const [finderAttempt, setFinderAttempt] = useState(0);
  const [openFilter, setOpenFilter] = useState<"town" | "region" | "subdivision" | null>(null);
  const [languageOpen, setLanguageOpen] = useState(false);
  const { control, handleSubmit, getValues, formState: { isSubmitting, errors: fieldErrors } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const selectedRegionCode = CAMEROON_REGIONS.find((region) => region.en === finderRegion)?.code;
  const selectedSubdivisionCode = CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === finderSubdivision)?.code;
  const subdivisionOptions = CAMEROON_SUBDIVISIONS.filter((subdivision) => !selectedRegionCode || subdivision.regionCode === selectedRegionCode);
  const normalizedTown = finderTown.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const townOptions = CAMEROON_LOCALITIES.filter((locality) => (!selectedRegionCode || locality.regionCode === selectedRegionCode) && (!selectedSubdivisionCode || locality.subdivisionCode === selectedSubdivisionCode)).filter((locality) => !normalizedTown || `${locality.en} ${locality.fr}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(normalizedTown));

  async function requestPasswordCode() {
    setResetBusy(true); setResetMessage("");
    try {
      const response = await fetch(`${apiBaseUrl}/v1/auth/school/password-reset/request`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: resetEmail }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? t("network"));
      setResetStep("verify");
      setResetMessage(i18n.language === "fr" ? "Si un compte enseignant actif correspond, un code a été envoyé à cette adresse." : "If an active teacher account matches, a verification code was sent to that address.");
    } catch (caught) { setResetMessage(caught instanceof Error ? caught.message : t("network")); }
    finally { setResetBusy(false); }
  }

  async function finishPasswordReset() {
    setResetBusy(true); setResetMessage("");
    try {
      const response = await fetch(`${apiBaseUrl}/v1/auth/school/password-reset/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: resetEmail, code: resetCode, newPassword: resetPassword }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? (i18n.language === "fr" ? "Code invalide ou expiré." : "The code is invalid or expired."));
      setResetMessage(result.message ?? (i18n.language === "fr" ? "Mot de passe réinitialisé." : "Password reset complete."));
      setError(result.message ?? (i18n.language === "fr" ? "Mot de passe réinitialisé. Connectez-vous avec le nouveau mot de passe." : "Password reset complete. Sign in with your new password."));
      setResetOpen(false); setResetStep("request"); setResetCode(""); setResetPassword("");
    } catch (caught) { setResetMessage(caught instanceof Error ? caught.message : t("network")); }
    finally { setResetBusy(false); }
  }

  useEffect(() => {
    if (!finderOpen) return;
    let cancelled = false;
    setFinderLoading(true);
    const timer = setTimeout(() => {
      const url = new URL(`${apiBaseUrl}/v1/public/institutions`);
      if (finderQuery.trim()) url.searchParams.set("query", finderQuery.trim());
      if (finderTown) url.searchParams.set("town", finderTown);
      if (finderRegion) url.searchParams.set("region", finderRegion);
      if (finderSubdivision) url.searchParams.set("division", finderSubdivision);
      url.searchParams.set("page", String(finderPage));
      url.searchParams.set("pageSize", "8");
      void fetch(url).then(async (response) => {
        if (!response.ok) throw new Error("Institution directory unavailable");
        return await response.json() as { data: Institution[]; pagination: { totalPages: number } };
      }).then((result) => { if (!cancelled) { setInstitutions(result.data); setFinderPages(Math.max(1, result.pagination.totalPages)); setFinderError(""); } }).catch(() => { if (!cancelled) setFinderError(t("network")); }).finally(() => { if (!cancelled) setFinderLoading(false); });
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [finderOpen, finderQuery, finderTown, finderRegion, finderSubdivision, finderPage, finderAttempt, t]);

  function selectInstitution(item: Institution) {
    setTenantSlug(item.slug);
    setInstitutionName(item.name);
    setFinderOpen(false);
    setError("");
  }

  function selectFinderTown(locality: (typeof CAMEROON_LOCALITIES)[number]) {
    setFinderTown(locality.en);
    setFinderRegion(getCameroonRegionName(locality.regionCode, "en"));
    setFinderSubdivision(getCameroonSubdivisionName(locality.subdivisionCode, "en"));
    setFinderPage(1);
    setOpenFilter(null);
  }

  function selectFinderSubdivision(subdivision: (typeof CAMEROON_SUBDIVISIONS)[number] | null) {
    setFinderSubdivision(subdivision?.en ?? "");
    if (subdivision) setFinderRegion(getCameroonRegionName(subdivision.regionCode, "en"));
    const currentTown = CAMEROON_LOCALITIES.find((locality) => locality.en.toLowerCase() === finderTown.trim().toLowerCase() || locality.fr.toLowerCase() === finderTown.trim().toLowerCase());
    if (subdivision && currentTown && currentTown.subdivisionCode !== subdivision.code) setFinderTown("");
    setFinderPage(1);
    setOpenFilter(null);
  }

  async function submit(value: Form) {
    setError("");
    if (!tenantSlug.trim()) {
      setError(i18n.language === "fr" ? "Veuillez d’abord sélectionner votre établissement." : "Please select your school before signing in.");
      return;
    }
    try {
      const response = await fetch(`${apiBaseUrl}/v1/auth/school/sign-in`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, ...value }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { code?: string; message?: string } | null;
        throw new Error(result?.code === "WEB_ONLY_ACCOUNT" ? webWorkspaceMessage : t("invalid"));
      }
      const session = await response.json() as AuthResponse;
      if (session.member.role !== selectedRole) {
        setError(t("roleMismatch", { defaultValue: i18n.language === "fr" ? "Le rôle sélectionné ne correspond pas à ce compte." : "The selected role does not match this account." }));
        return;
      }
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

  return (
    <KeyboardAvoidingView style={styles.canvas} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.scrollContent, tablet && styles.scrollContentTablet]} keyboardShouldPersistTaps="handled">
        <View style={[styles.formPane, tablet && styles.formPaneTablet]}>
          {!tablet && (
            <View style={styles.mobileTop}>
              <View style={styles.brandLine}><BrandMark size={40} /><View><Text style={styles.brand}>{t("brand")}</Text><Text style={styles.brandCaption}>School Management System</Text></View></View>
              <View style={styles.languageWrap}><Pressable accessibilityRole="button" accessibilityLabel={t("changeLanguage")} accessibilityState={{ expanded: languageOpen }} onPress={() => setLanguageOpen(!languageOpen)} style={styles.lang}><Text style={styles.langText}>{i18n.language === "en" ? "English" : "Français"}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable>{languageOpen && <View style={styles.languageMenu}>{(["en", "fr"] as const).map((language) => <Pressable key={language} accessibilityRole="button" onPress={() => { void i18n.changeLanguage(language); setLanguageOpen(false); }} style={styles.languageOption}><Text style={styles.langText}>{language === "en" ? "English" : "Français"}</Text></Pressable>)}</View>}</View>
            </View>
          )}
          {tablet && <View style={[styles.languageWrap, styles.tabletLangWrap]}><Pressable accessibilityRole="button" accessibilityLabel={t("changeLanguage")} accessibilityState={{ expanded: languageOpen }} onPress={() => setLanguageOpen(!languageOpen)} style={styles.tabletLanguage}><Text style={styles.langText}>{i18n.language === "en" ? "English" : "Français"}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable>{languageOpen && <View style={styles.languageMenu}>{(["en", "fr"] as const).map((language) => <Pressable key={language} accessibilityRole="button" onPress={() => { void i18n.changeLanguage(language); setLanguageOpen(false); }} style={styles.languageOption}><Text style={styles.langText}>{language === "en" ? "English" : "Français"}</Text></Pressable>)}</View>}</View>}
          <Text style={styles.heading}>{t("signIn")}</Text>
          <View style={styles.selectedChoice}><View style={styles.institutionIdentity}><View style={styles.institutionCrest}><BrandMark size={30} /></View><View style={styles.institutionCopy}><Text style={styles.institutionName}>{institutionName || t("chooseSchool")}</Text><Text style={styles.institutionMeta}>{institutionName ? t("selectedInstitutionHint", { defaultValue: i18n.language === "fr" ? "Établissement sélectionné" : "Selected institution" }) : t("finderHint")}</Text></View></View><Pressable accessibilityRole="button" accessibilityLabel={t("chooseSchool")} onPress={() => { setFinderOpen(true); setFinderPage(1); }} style={styles.changeInstitution}><Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx="10.8" cy="10.8" r="6.8" fill="none" stroke={colors.forest} strokeWidth="1.8"/><Path d="m16 16 4.2 4.2" fill="none" stroke={colors.forest} strokeWidth="1.8" strokeLinecap="round"/></Svg><Text style={styles.findInstitutionText}>{t("finderHint")}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m9 6 6 6-6 6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable></View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{i18n.language === "fr" ? "Rôle" : "Role"}</Text>
            <View style={styles.roleWrap}><Pressable accessibilityRole="button" accessibilityLabel={i18n.language === "fr" ? "Rôle" : "Role"} accessibilityState={{ expanded: roleOpen }} onPress={() => setRoleOpen(!roleOpen)} style={styles.roleSelect}><Text style={selectedRole ? styles.roleValue : styles.rolePlaceholder}>{selectedRole ? roleLabels[selectedRole] : t("selectRole", { defaultValue: i18n.language === "fr" ? "Sélectionnez votre rôle" : "Select your role" })}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable>{roleOpen && <View style={styles.roleMenu}>{signInRoles.map((role) => <Pressable key={role} accessibilityRole="button" onPress={() => { setSelectedRole(role); setRoleOpen(false); }} style={styles.roleOption}><Text style={styles.roleValue}>{i18n.language === "fr" ? ({ SCHOOL_ADMIN: "Administrateur", PRINCIPAL: "Proviseur", EXAM_OFFICER: "Responsable des examens", TEACHER: "Enseignant", BURSAR: "Comptable", PARENT: "Parent" } as const)[role] : roleLabels[role]}</Text></Pressable>)}</View>}</View>
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t("email")}</Text>
            <Controller control={control} name="email" render={({ field: { value, onChange, onBlur } }) => <TextInput value={value} onChangeText={onChange} onBlur={onBlur} placeholder={t("emailAddress", { defaultValue: i18n.language === "fr" ? "Adresse e-mail" : "Email address" })} placeholderTextColor={colors.muted} autoCapitalize="none" autoComplete="email" keyboardType="email-address" returnKeyType="next" style={[styles.input, fieldErrors.email && styles.inputError]} accessibilityLabel={t("email")} accessibilityHint={fieldErrors.email ? t("emailInvalid") : undefined} />}
            />
            {fieldErrors.email && <Text accessibilityRole="alert" style={styles.fieldError}>{t("emailInvalid")}</Text>}
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t("password")}</Text>
            <View style={styles.passwordWrap}>
              <Controller control={control} name="password" render={({ field: { value, onChange, onBlur } }) => <TextInput value={value} onChangeText={onChange} onBlur={onBlur} placeholder={t("password")} placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoComplete="current-password" returnKeyType="done" onSubmitEditing={() => { void handleSubmit(submit)(); }} style={[styles.input, styles.passwordInput, fieldErrors.password && styles.inputError]} accessibilityLabel={t("password")} accessibilityHint={fieldErrors.password ? t("passwordRequired") : undefined} />}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? t("hidePassword") : t("showPassword")} accessibilityState={{ selected: showPassword }} onPress={() => setShowPassword(!showPassword)} style={styles.passwordToggle}><Text style={styles.passwordToggleText}>{showPassword ? t("hide") : t("show")}</Text></Pressable>
            </View>
            {fieldErrors.password && <Text accessibilityRole="alert" style={styles.fieldError}>{t("passwordRequired")}</Text>}
            <Pressable style={styles.forgotLink} onPress={() => { setResetEmail(getValues("email")); setResetMessage(""); setResetStep("request"); setResetOpen(true); }}><Text style={styles.forgotText}>{i18n.language === "fr" ? "Mot de passe oublié ?" : "Forgot password?"}</Text></Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityState={{ busy: isSubmitting }} onPress={() => { setError(""); if (!tenantSlug.trim()) { setError(i18n.language === "fr" ? "Veuillez d’abord sélectionner votre établissement." : "Please select your school before signing in."); return; } if (!selectedRole) { setError(i18n.language === "fr" ? "Veuillez sélectionner votre rôle." : "Please select your role."); return; } const current = getValues(); if (!current.email.trim()) { setError(t("emailInvalid")); return; } if (!current.password) { setError(t("passwordRequired")); return; } void handleSubmit(submit)(); }} style={({ pressed }) => [styles.button, pressed && !isSubmitting && styles.pressed]}>
            {isSubmitting ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{t("signIn")}</Text>}
          </Pressable>
          <View style={styles.accountHelp}><Text style={styles.accountHelpText}>{i18n.language === "fr" ? "Pas encore de compte ? " : "Don’t have an account? "}</Text><Pressable accessibilityRole="link" onPress={() => { const site = process.env.EXPO_PUBLIC_SITE_URL; if (site) void Linking.openURL(`${site.replace(/\/$/, "")}/#contact`); }}><Text style={styles.accountHelpLink}>{i18n.language === "fr" ? "Demander une offre de lancement" : "Request introductory offer"}</Text></Pressable></View>

        </View>
      </ScrollView>
      <Modal visible={finderOpen} transparent animationType="fade" presentationStyle="overFullScreen" onRequestClose={() => setFinderOpen(false)}>
        <Pressable style={[styles.finderBackdrop, width < 700 && styles.finderBackdropMobile]} onPress={() => setFinderOpen(false)}><Pressable style={[styles.finderModal, width < 700 && styles.finderModalMobile]} onPress={() => undefined}>
          <View style={styles.finderHeader}><View><Text style={styles.finderTitle}>{t("chooseSchool")}</Text><Text style={styles.finderHint}>{t("finderHint")}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={t("back")} onPress={() => setFinderOpen(false)} style={styles.finderClose}><Text style={styles.finderCloseText}>×</Text></Pressable></View>
          <View style={styles.finderSearch}><Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx="10.8" cy="10.8" r="6.8" fill="none" stroke={colors.forest} strokeWidth="1.8"/><Path d="m16 16 4.2 4.2" fill="none" stroke={colors.forest} strokeWidth="1.8" strokeLinecap="round"/></Svg><TextInput value={finderQuery} onChangeText={(value) => { setFinderQuery(value); setFinderPage(1); }} placeholder={t("searchLabel")} placeholderTextColor={colors.muted} style={styles.finderSearchInput} accessibilityLabel={t("searchLabel")} returnKeyType="search" /></View>
          <View style={styles.filterFields}>
            <View style={styles.filterWrap}><Text style={styles.filterLabel}>{t("region")}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("region")} accessibilityState={{ expanded: openFilter === "region" }} onPress={() => setOpenFilter(openFilter === "region" ? null : "region")} style={styles.filterSelect}><Text style={finderRegion ? styles.filterValue : styles.filterPlaceholder}>{finderRegion ? (i18n.language === "fr" ? CAMEROON_REGIONS.find((region) => region.en === finderRegion)?.fr : finderRegion) : t("region")}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable>{openFilter === "region" && <View style={styles.filterMenu}><ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">{[null, ...CAMEROON_REGIONS].map((region) => { const all = t("all", { defaultValue: i18n.language === "fr" ? "Tous" : "All" }); const label = region ? (i18n.language === "fr" ? region.fr : region.en) : all; return <Pressable key={region?.code ?? "all-regions"} accessibilityRole="button" onPress={() => { const nextCode = region?.code; const currentSubdivision = CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === finderSubdivision); const currentTown = CAMEROON_LOCALITIES.find((locality) => locality.en.toLowerCase() === finderTown.trim().toLowerCase() || locality.fr.toLowerCase() === finderTown.trim().toLowerCase()); setFinderRegion(region?.en ?? ""); if (!nextCode || currentSubdivision?.regionCode !== nextCode) setFinderSubdivision(""); if (!nextCode && currentTown || nextCode && currentTown && currentTown.regionCode !== nextCode) setFinderTown(""); setFinderPage(1); setOpenFilter(null); }} style={styles.filterOption}><Text style={styles.filterOptionText}>{label}</Text></Pressable>; })}</ScrollView></View>}</View>
            <View style={styles.filterWrap}><Text style={styles.filterLabel}>{i18n.language === "fr" ? "Département" : "Subdivision"}</Text><Pressable accessibilityRole="button" accessibilityLabel={i18n.language === "fr" ? "Département" : "Subdivision"} accessibilityState={{ expanded: openFilter === "subdivision" }} onPress={() => setOpenFilter(openFilter === "subdivision" ? null : "subdivision")} style={styles.filterSelect}><Text numberOfLines={1} style={finderSubdivision ? styles.filterValue : styles.filterPlaceholder}>{finderSubdivision ? (i18n.language === "fr" ? CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === finderSubdivision)?.fr : finderSubdivision) : (i18n.language === "fr" ? "Tous les départements" : "All subdivisions")}</Text><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable>{openFilter === "subdivision" && <View style={styles.filterMenu}><ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"><Pressable accessibilityRole="button" onPress={() => selectFinderSubdivision(null)} style={styles.filterOption}><Text style={styles.filterOptionText}>{i18n.language === "fr" ? "Tous les départements" : "All subdivisions"}</Text></Pressable>{subdivisionOptions.map((subdivision) => <Pressable key={subdivision.code} accessibilityRole="button" onPress={() => selectFinderSubdivision(subdivision)} style={styles.filterOption}><Text style={styles.filterOptionText}>{i18n.language === "fr" ? subdivision.fr : subdivision.en}</Text></Pressable>)}</ScrollView></View>}</View>
            <View style={[styles.filterWrap, styles.filterTownGroup]}><Text style={styles.filterLabel}>{t("town")}</Text><View style={styles.filterTownInput}><TextInput value={finderTown} onFocus={() => setOpenFilter("town")} onChangeText={(value) => { setFinderTown(value); setFinderPage(1); setOpenFilter("town"); }} placeholder={t("town")} placeholderTextColor={colors.muted} style={styles.filterTownTextInput} accessibilityLabel={t("town")} accessibilityHint={i18n.language === "fr" ? "Saisissez ou choisissez une ville." : "Type or choose a town."} returnKeyType="search"/><Pressable accessibilityRole="button" accessibilityLabel={i18n.language === "fr" ? "Afficher les villes" : "Show towns"} accessibilityState={{ expanded: openFilter === "town" }} onPress={() => setOpenFilter(openFilter === "town" ? null : "town")} style={styles.filterTownToggle}><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="m6 9 6 6 6-6" fill="none" stroke={colors.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></Svg></Pressable></View>{openFilter === "town" && townOptions.length > 0 && <View style={styles.filterMenu}><ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">{townOptions.map((locality) => <Pressable key={`${locality.regionCode}-${locality.en}`} accessibilityRole="button" onPress={() => selectFinderTown(locality)} style={styles.filterOption}><View style={styles.townOptionCopy}><Text style={styles.filterOptionText}>{i18n.language === "fr" ? locality.fr : locality.en}</Text><Text style={styles.townOptionRegion}>{i18n.language === "fr" ? getCameroonSubdivisionName(locality.subdivisionCode, "fr") : getCameroonSubdivisionName(locality.subdivisionCode, "en")}</Text></View></Pressable>)}</ScrollView></View>}</View>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.finderResults}>{finderLoading ? <View style={styles.finderSkeletonList} accessibilityRole="progressbar" accessibilityLabel={i18n.language === "fr" ? "Chargement des établissements" : "Loading institutions"}>{[0, 1, 2].map((row) => <View key={row} style={styles.finderSkeletonRow}><View style={styles.finderSkeletonIcon}/><View style={styles.finderSkeletonCopy}><View style={styles.finderSkeletonTitle}/><View style={styles.finderSkeletonMeta}/></View></View>)}</View> : null}{finderError ? <View style={styles.finderErrorRow}><Text accessibilityRole="alert" style={styles.error}>{finderError}</Text><Pressable accessibilityRole="button" onPress={() => setFinderAttempt((value) => value + 1)} style={styles.finderRetry}><Text style={styles.pageButtonText}>{t("retry")}</Text></Pressable></View> : null}{!finderLoading && !finderError && institutions.length === 0 ? <Text style={styles.institutionEmpty}>{t("empty")}</Text> : null}{institutions.map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => selectInstitution(item)} style={styles.institutionOption}><View style={styles.institutionCrest}><BrandMark size={30} /></View><View style={styles.institutionCopy}><Text style={styles.institutionName}>{item.name}</Text><Text style={styles.institutionMeta}>{item.town} · {item.region} · {item.code}</Text></View><Text style={styles.finderCloseText}>›</Text></Pressable>)}</ScrollView>
          <View style={styles.finderPagination}><Pressable disabled={finderPage <= 1} accessibilityRole="button" accessibilityLabel={t("previousPage")} onPress={() => setFinderPage((value) => value - 1)} style={styles.pageButton}><Text style={styles.pageButtonText}>‹ {t("previous")}</Text></Pressable><Text style={styles.pageLabel}>{t("pageCount", { page: finderPage, total: finderPages })}</Text><Pressable disabled={finderPage >= finderPages} accessibilityRole="button" accessibilityLabel={t("nextPage")} onPress={() => setFinderPage((value) => value + 1)} style={styles.pageButton}><Text style={styles.pageButtonText}>{t("next")} ›</Text></Pressable></View>
        </Pressable></Pressable>
      </Modal>
      <Modal visible={resetOpen} transparent animationType="fade" presentationStyle="overFullScreen" onRequestClose={() => setResetOpen(false)}>
        <View style={styles.finderBackdrop}><View style={styles.resetDialog}>
          <View style={styles.finderHeader}><View><Text style={styles.finderTitle}>{i18n.language === "fr" ? "Réinitialiser le mot de passe" : "Reset your password"}</Text><Text style={styles.finderHint}>{i18n.language === "fr" ? "Un code sera envoyé à l’adresse de votre compte enseignant." : "We’ll send a code to your teacher account email."}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={i18n.language === "fr" ? "Fermer" : "Close"} onPress={() => setResetOpen(false)} style={styles.finderClose}><Text style={styles.finderCloseText}>×</Text></Pressable></View>
          <Text style={styles.label}>{i18n.language === "fr" ? "Adresse e-mail de l’enseignant" : "Teacher email address"}</Text><TextInput value={resetEmail} onChangeText={setResetEmail} placeholder={i18n.language === "fr" ? "nom@établissement.cm" : "name@school.org"} placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={styles.input} />
          {resetStep === "verify" && <><Text style={styles.label}>{i18n.language === "fr" ? "Code à 6 chiffres" : "6 digit code"}</Text><TextInput value={resetCode} onChangeText={(value) => setResetCode(value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={6} style={styles.input} /><Text style={styles.label}>{i18n.language === "fr" ? "Nouveau mot de passe" : "New password"}</Text><TextInput value={resetPassword} onChangeText={setResetPassword} placeholder={i18n.language === "fr" ? "12 caractères minimum" : "At least 12 characters"} placeholderTextColor={colors.muted} secureTextEntry style={styles.input} /></>}
          {resetMessage ? <Text accessibilityRole="alert" style={styles.resetMessage}>{resetMessage}</Text> : null}
          <Pressable accessibilityRole="button" disabled={resetBusy || !tenantSlug || !resetEmail.includes("@") || (resetStep === "verify" && (resetCode.length !== 6 || resetPassword.length < 12))} onPress={() => { void (resetStep === "request" ? requestPasswordCode() : finishPasswordReset()); }} style={[styles.button, (resetBusy || !tenantSlug || (resetStep === "verify" && (resetCode.length !== 6 || resetPassword.length < 12))) && styles.resetButtonDisabled]}>{resetBusy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{resetStep === "request" ? (i18n.language === "fr" ? "Envoyer le code" : "Send verification code") : (i18n.language === "fr" ? "Vérifier et réinitialiser" : "Verify and reset password")}</Text>}</Pressable>
          {resetStep === "verify" && <Pressable accessibilityRole="button" disabled={resetBusy} onPress={() => void requestPasswordCode()} style={styles.resendButton}><Text style={styles.accountHelpLink}>{i18n.language === "fr" ? "Renvoyer le code" : "Resend code"}</Text></Pressable>}
        </View></View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: colors.canvas },
  scrollContent: { flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center", padding: space.md },
  scrollContentTablet: { maxWidth: 600, minHeight: "100%", justifyContent: "center", padding: space.xl },
  formPane: { flex: 1, paddingTop: space.sm, gap: space.md },
  formPaneTablet: { width: "100%", maxWidth: 520, alignSelf: "center" },
  tabletLanguage: { minHeight: 44, alignSelf: "flex-end", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 0 },
  mobileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  languageWrap: { position: "relative", zIndex: 10 }, tabletLangWrap: { alignSelf: "flex-end" }, languageMenu: { position: "absolute", top: 48, right: 0, minWidth: 130, zIndex: 20, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, elevation: 8 }, languageOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  brandLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  brand: { fontFamily: fontFamily.display, color: colors.forest, fontSize: 16, fontWeight: "700" },
  brandCaption: { fontFamily: fontFamily.regular, marginTop: 2, color: colors.muted, fontSize: 12 },
  lang: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 0, backgroundColor: "transparent" },

  langText: { fontFamily: fontFamily.medium, color: "#344b3e", fontWeight: "600", fontSize: 13 },
  heading: { fontFamily: fontFamily.display, marginTop: space.xl, marginBottom: 4, color: colors.ink, fontSize: type.pageTitle, fontWeight: "700" },
  fieldGroup: { gap: 8 }, forgotLink: { alignSelf: "flex-end", paddingVertical: 3 },
  selectedChoice: { gap: space.md, marginTop: space.md, marginBottom: space.md, padding: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  institutionIdentity: { flexDirection: "row", alignItems: "center", gap: 10 },
  changeInstitution: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 14, borderWidth: 1, borderColor: "#cfddd4", borderRadius: 10, backgroundColor: colors.surface },
  findInstitutionText: { flex: 1, fontFamily: fontFamily.medium, color: colors.muted, fontSize: 14 },
  finderBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: "rgba(15,36,28,.58)" },
  finderBackdropMobile: { alignItems: "stretch", justifyContent: "flex-end", padding: 0 },
  resetDialog: { width: "100%", maxWidth: 480, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface, elevation: 16 }, resetMessage: { fontFamily: fontFamily.regular, marginTop: space.sm, color: colors.muted, fontSize: 13 }, resetButtonDisabled: { opacity: 0.55 }, resendButton: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
  finderSearch: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface }, finderSearchInput: { flex: 1, minWidth: 0, minHeight: 46, paddingVertical: 8, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 14 },
  filterLabel: { fontFamily: fontFamily.bold, marginBottom: 8, color: colors.ink, fontSize: 12, fontWeight: "700" }, filterInput: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 14 },  filterTownInput: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center" }, filterTownTextInput: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 12, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 14 }, filterTownToggle: { width: 42, height: 46, alignItems: "center", justifyContent: "center" }, townOptionCopy: { gap: 2 }, townOptionRegion: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 11 },
  finderSkeletonList: { gap: 8, paddingVertical: space.md }, finderSkeletonRow: { minHeight: 68, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 12 }, finderSkeletonIcon: { width: 42, height: 42, borderRadius: 9, backgroundColor: "#e7eee8" }, finderSkeletonCopy: { flex: 1, gap: 8 }, finderSkeletonTitle: { width: "62%", height: 11, borderRadius: 6, backgroundColor: "#dfe8e0" }, finderSkeletonMeta: { width: "42%", height: 9, borderRadius: 6, backgroundColor: "#e9efea" },
  finderErrorRow: { gap: 8, padding: 12, borderWidth: 1, borderColor: "#efdbd8", borderRadius: radius.md, backgroundColor: "#fff7f5" }, finderRetry: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center", paddingHorizontal: 4 },  finderModalMobile: { width: "100%", maxWidth: "100%", maxHeight: "92%", borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },  finderModal: { width: "100%", maxWidth: 710, maxHeight: "90%", overflow: "hidden", padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, elevation: 16 }, finderHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: space.md }, finderTitle: { fontFamily: fontFamily.display, fontSize: 22, fontWeight: "700", color: colors.ink }, finderHint: { fontFamily: fontFamily.regular, color: colors.muted, marginTop: 4 }, finderClose: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.canvas, alignItems: "center", justifyContent: "center" }, finderCloseText: { fontSize: 25, color: colors.forest }, filterFields: { flexDirection: "column", gap: 10, marginTop: 8 }, filterWrap: { position: "relative", zIndex: 2, width: "100%" }, filterTownGroup: { zIndex: 1 }, filterSelect: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, filterValue: { fontFamily: fontFamily.medium, color: colors.ink }, filterPlaceholder: { fontFamily: fontFamily.regular, color: colors.muted }, filterMenu: { position: "absolute", top: 74, left: 0, right: 0, maxHeight: 220, zIndex: 5, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, elevation: 8 }, filterOption: { minHeight: 42, justifyContent: "center", paddingHorizontal: 12 }, filterOptionText: { fontFamily: fontFamily.regular, color: colors.ink }, finderResults: { flex: 1, paddingVertical: space.md, gap: 8 }, institutionOption: { minHeight: 68, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: 10 }, institutionCrest: { width: 42, height: 42, borderRadius: 9, backgroundColor: "#edf5ef", alignItems: "center", justifyContent: "center" }, institutionCopy: { flex: 1 }, institutionName: { fontFamily: fontFamily.bold, color: colors.ink, fontWeight: "700" }, institutionMeta: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 12, marginTop: 3 }, institutionEmpty: { fontFamily: fontFamily.regular, padding: 16, textAlign: "center", color: colors.muted }, finderPagination: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line }, pageButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 7 }, pageButtonText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 11 }, pageLabel: { fontFamily: fontFamily.medium, color: colors.muted, fontSize: 12 },
  input: { fontFamily: fontFamily.regular, width: "100%", minHeight: 50, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.ink },
  inputError: { borderColor: colors.danger },
  label: { fontFamily: fontFamily.bold, marginTop: 0, marginBottom: 8, color: colors.ink, fontSize: 13, fontWeight: "700" },
  accountHelp: { marginTop: 2, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center" }, accountHelpText: { fontFamily: fontFamily.regular, color: colors.muted, fontSize: 13 }, accountHelpLink: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13, textDecorationLine: "underline" },
  forgotText: { fontFamily: fontFamily.medium, color: colors.forest, fontSize: 12 },
  fieldError: { fontFamily: fontFamily.regular, marginTop: 5, color: colors.danger, fontSize: 13 },
  passwordWrap: { position: "relative", justifyContent: "center" },
  roleWrap: { position: "relative", zIndex: 5 }, roleSelect: { minHeight: 50, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, roleValue: { fontFamily: fontFamily.regular, color: colors.ink }, rolePlaceholder: { fontFamily: fontFamily.regular, color: colors.muted }, roleMenu: { position: "absolute", top: 52, left: 0, right: 0, maxHeight: 260, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, elevation: 8 }, roleOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 13 },
  passwordInput: { paddingRight: 68 },
  passwordToggle: { position: "absolute", right: 5, minWidth: 58, minHeight: 44, alignItems: "center", justifyContent: "center" },
  passwordToggleText: { fontFamily: fontFamily.bold, color: colors.forest, fontSize: 13, fontWeight: "700" },
  button: { minHeight: 50, marginTop: space.lg, borderRadius: radius.md, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.82 },
  buttonText: { fontFamily: fontFamily.extraBold, color: "white", fontWeight: "800" },
  error: { fontFamily: fontFamily.regular, marginTop: 12, padding: 12, borderRadius: radius.sm, backgroundColor: "#fff0ef", color: colors.danger, fontSize: 14 },
});
