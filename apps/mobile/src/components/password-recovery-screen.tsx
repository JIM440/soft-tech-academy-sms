import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { colors, radius, space, type } from "@academy/design-tokens";
import { apiBaseUrl } from "../api";
import { BrandMark } from "./brand-mark";
import { fontFamily } from "./fonts";
import { clearPasswordResetEmail, getPasswordResetCode, getPasswordResetEmail, setPasswordResetCode, setPasswordResetEmail } from "../auth/password-reset-context";

type RecoveryStep = "request" | "verify" | "new-password";
type RecoveryParams = { tenantSlug?: string; institutionName?: string };

export function PasswordRecoveryScreen({ step }: { step: RecoveryStep }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<RecoveryParams>();
  const tenantSlug = params.tenantSlug ?? "";
  const institutionName = params.institutionName ?? "";
  const french = i18n.language === "fr";
  const [email, setEmail] = useState(getPasswordResetEmail());
  const [code, setCode] = useState(getPasswordResetCode());
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const requestMutation = useMutation({ mutationFn: async (nextEmail: string) => { const response = await fetch(`${apiBaseUrl}/v1/auth/school/password-reset/request`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: nextEmail }) }); const result = await response.json().catch(() => ({})) as { message?: string }; if (!response.ok) throw new Error(result.message ?? t("network")); return result.message; } });
  const codeMutation = useMutation({ mutationFn: async () => { const response = await fetch(`${apiBaseUrl}/v1/auth/school/password-reset/verify-code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: email.trim(), code }) }); const result = await response.json().catch(() => ({})) as { message?: string }; if (!response.ok) throw new Error(result.message ?? (french ? "Code invalide ou expiré." : "The code is invalid or expired.")); return result.message; } });
  const resetMutation = useMutation({ mutationFn: async () => { const response = await fetch(`${apiBaseUrl}/v1/auth/school/password-reset/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: email.trim(), code, newPassword: password }) }); const result = await response.json().catch(() => ({})) as { message?: string }; if (!response.ok) throw new Error(result.message ?? (french ? "Code invalide ou expiré." : "The code is invalid or expired.")); return result.message; } });
  const busy = requestMutation.isPending || codeMutation.isPending || resetMutation.isPending;
  const signIn = () => router.replace({ pathname: "/sign-in", params: { slug: tenantSlug, name: institutionName } });

  async function submitRequest() {
    setError(""); setMessage("");
    try {
      await requestMutation.mutateAsync(email.trim());
      setPasswordResetEmail(email);
      router.push({ pathname: "/verify-code" as never, params: { tenantSlug, institutionName } });
    } catch (caught) { setError(caught instanceof Error ? caught.message : t("network")); }
  }

  async function submitCode() {
    setError(""); setMessage("");
    try {
      await codeMutation.mutateAsync();
      setPasswordResetCode(code);
      router.push({ pathname: "/reset-password" as never, params: { tenantSlug, institutionName } });
    } catch (caught) { setError(caught instanceof Error ? caught.message : (french ? "Code invalide ou expiré." : "The code is invalid or expired.")); }
  }

  async function submitReset() {
    setError(""); setMessage("");
    try {
      const result = await resetMutation.mutateAsync();
      clearPasswordResetEmail();
      setMessage(result ?? (french ? "Mot de passe réinitialisé. Connectez-vous avec le nouveau mot de passe." : "Password reset complete. Sign in with your new password."));
      setCode(""); setPassword("");
    } catch (caught) { setError(caught instanceof Error ? caught.message : t("network")); }
  }

  async function resendCode() {
    setError(""); setMessage("");
    try { await requestMutation.mutateAsync(email.trim()); setPasswordResetEmail(email); setPasswordResetCode(""); setCode(""); setMessage(french ? "Si un compte enseignant actif correspond, un code a été envoyé à cette adresse." : "If an active teacher account matches, a verification code was sent to that address."); }
    catch (caught) { setError(caught instanceof Error ? caught.message : t("network")); }
  }

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
      <View style={styles.card}>
        <View style={styles.brandLine}><BrandMark size={42} /><View><Text style={styles.brand}>{t("brand")}</Text><Text style={styles.caption}>School Management System</Text></View></View>
        <Pressable accessibilityRole="link" onPress={signIn} style={styles.backLink}><Text style={styles.backText}>{french ? "‹ Retour à la connexion" : "‹ Back to sign in"}</Text></Pressable>
        <Text style={styles.title}>{step === "request" ? (french ? "Mot de passe oublié ?" : "Forgot your password?") : step === "verify" ? (french ? "Vérifier le code" : "Verify your code") : (french ? "Choisir un nouveau mot de passe" : "Choose a new password")}</Text>
        <Text style={styles.copy}>{step === "request" ? (french ? "Nous enverrons un code de vérification à l’adresse associée à votre compte enseignant." : "We’ll send a verification code to the email address on your teacher account.") : step === "verify" ? (french ? "Saisissez le code à 6 chiffres envoyé à votre adresse e-mail." : "Enter the 6 digit code sent to your email address.") : (french ? "Votre code a été vérifié. Choisissez un mot de passe d’au moins 12 caractères." : "Your code has been verified. Choose a password with at least 12 characters.")}</Text>
        {institutionName ? <Text style={styles.institution}>{institutionName}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {message ? <Text accessibilityRole="status" style={styles.notice}>{message}</Text> : null}
        {step === "request" ? <>
          <Text style={styles.label}>{french ? "Adresse e-mail de l’enseignant" : "Teacher email address"}</Text>
          <TextInput autoFocus value={email} onChangeText={setEmail} placeholder={french ? "nom@établissement.cm" : "name@school.org"} placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={styles.input} />
          <Pressable accessibilityRole="button" disabled={busy || !tenantSlug || !email.includes("@")} onPress={() => void submitRequest()} style={[styles.button, (busy || !tenantSlug || !email.includes("@")) && styles.disabled]}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{french ? "Envoyer le code" : "Send verification code"}</Text>}</Pressable>
        </> : step === "verify" ? !email ? <><Text style={styles.copy}>{french ? "Votre demande a expiré. Recommencez pour recevoir un nouveau code." : "Your request has expired. Start again to receive a new code."}</Text><Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: "/forgot-password" as never, params: { tenantSlug, institutionName } })} style={styles.button}><Text style={styles.buttonText}>{french ? "Demander un nouveau code" : "Request a new code"}</Text></Pressable></> : <>
          <Text style={styles.emailHint}>{email}</Text>
          <Text style={styles.label}>{french ? "Code à 6 chiffres" : "6 digit code"}</Text>
          <TextInput autoFocus value={code} onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={6} style={styles.input} />
          <Pressable accessibilityRole="button" disabled={busy || !tenantSlug || code.length !== 6} onPress={() => void submitCode()} style={[styles.button, (busy || !tenantSlug || code.length !== 6) && styles.disabled]}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{french ? "Vérifier le code" : "Verify code"}</Text>}</Pressable>
          <Pressable accessibilityRole="button" disabled={busy || !email.includes("@")} onPress={() => void resendCode()} style={styles.resend}><Text style={styles.resendText}>{french ? "Renvoyer le code" : "Resend code"}</Text></Pressable>
        </> : message ? <><Text accessibilityRole="status" style={styles.notice}>{message}</Text><Pressable accessibilityRole="button" onPress={signIn} style={styles.button}><Text style={styles.buttonText}>{french ? "Se connecter" : "Sign in"}</Text></Pressable></> : !code ? <><Text style={styles.copy}>{french ? "Aucun code vérifié n’a été trouvé. Recommencez la récupération." : "No verified code was found. Start the recovery flow again."}</Text><Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: "/forgot-password" as never, params: { tenantSlug, institutionName } })} style={styles.button}><Text style={styles.buttonText}>{french ? "Demander un nouveau code" : "Request a new code"}</Text></Pressable></> : <>
          {email ? <Text style={styles.emailHint}>{email}</Text> : null}
          <Text style={styles.label}>{french ? "Nouveau mot de passe" : "New password"}</Text>
          <TextInput autoFocus value={password} onChangeText={setPassword} placeholder={french ? "12 caractères minimum" : "At least 12 characters"} placeholderTextColor={colors.muted} secureTextEntry autoComplete="new-password" style={styles.input} />
          <Pressable accessibilityRole="button" disabled={busy || !tenantSlug || password.length < 12} onPress={() => void submitReset()} style={[styles.button, (busy || !tenantSlug || password.length < 12) && styles.disabled]}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>{french ? "Réinitialiser le mot de passe" : "Reset password"}</Text>}</Pressable>
        </>}
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.canvas }, scroll: { flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center", justifyContent: "center", padding: space.md }, card: { padding: space.lg, gap: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface }, brandLine: { flexDirection: "row", alignItems: "center", gap: 11, marginBottom: space.xs }, brand: { color: colors.forestDeep, fontFamily: fontFamily.bold, fontSize: 17, fontWeight: "700" }, caption: { marginTop: 2, color: colors.muted, fontFamily: fontFamily.regular, fontSize: 11 }, backLink: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 8 }, backText: { color: colors.forest, fontFamily: fontFamily.medium, fontSize: 13 }, title: { marginTop: space.xs, color: colors.ink, fontFamily: fontFamily.display, fontSize: type.pageTitle, fontWeight: "700" }, copy: { marginBottom: space.sm, color: colors.muted, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 }, institution: { color: colors.forest, fontFamily: fontFamily.medium, fontSize: 13 }, emailHint: { color: colors.muted, fontFamily: fontFamily.medium, fontSize: 13 }, label: { marginTop: space.xs, color: colors.ink, fontFamily: fontFamily.bold, fontSize: 13, fontWeight: "700" }, input: { width: "100%", minHeight: 50, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.ink, fontFamily: fontFamily.regular }, button: { minHeight: 52, alignItems: "center", justifyContent: "center", marginTop: space.sm, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.forest }, buttonText: { color: "white", fontFamily: fontFamily.bold, fontSize: 14, fontWeight: "700" }, disabled: { opacity: 0.55 }, error: { padding: 11, borderWidth: 1, borderColor: "#efdbd8", borderRadius: radius.sm, backgroundColor: "#fff7f5", color: colors.danger, fontFamily: fontFamily.regular, fontSize: 13 }, notice: { padding: 11, borderWidth: 1, borderColor: "#cfe3d4", borderRadius: radius.sm, backgroundColor: "#f1f8f2", color: colors.forest, fontFamily: fontFamily.regular, fontSize: 13 }, resend: { minHeight: 44, alignItems: "center", justifyContent: "center" }, resendText: { color: colors.forest, fontFamily: fontFamily.bold, fontSize: 13, textDecorationLine: "underline" } });
