"use client";

import { useEffect, useState } from "react";
import { playSuccessSound, playSuccessSoundBeforeNavigation } from "../../../lib/success-sound";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export function PasswordRecoveryForm({ tenantSlug, step, initialLanguage = "en" }: { tenantSlug: string; step: "request" | "verify" | "new-password"; initialLanguage?: string | undefined }) {
  const [language, setLanguage] = useState<"en" | "fr">(initialLanguage === "fr" ? "fr" : "en");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const signInUrl = `/s/${encodeURIComponent(tenantSlug)}/sign-in`;
  const verifyUrl = `/s/${encodeURIComponent(tenantSlug)}/verify-code?lang=${language}`;
  const resetUrl = `/s/${encodeURIComponent(tenantSlug)}/reset-password?lang=${language}`;

  useEffect(() => {
    try {
      setEmail(window.sessionStorage.getItem(`softtech-password-reset:${tenantSlug}`) ?? "");
      if (step === "new-password") setCode(window.sessionStorage.getItem(`softtech-password-reset-code:${tenantSlug}`) ?? "");
    } catch { setEmail(""); setCode(""); }
  }, [step, tenantSlug]);

  async function requestCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${api}/v1/auth/school/password-reset/request`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: email.trim() }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? (language === "fr" ? "Impossible d’envoyer le code. Réessayez." : "Could not send the code. Try again."));
      await playSuccessSoundBeforeNavigation();
      try { window.sessionStorage.setItem(`softtech-password-reset:${tenantSlug}`, email.trim()); } catch { /* The reset page lets the user re-enter the address. */ }
      window.location.assign(verifyUrl);
    } catch (caught) { setError(caught instanceof Error ? caught.message : (language === "fr" ? "Vérifiez votre connexion et réessayez." : "Check your connection and try again.")); }
    finally { setBusy(false); }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${api}/v1/auth/school/password-reset/verify-code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: email.trim(), code: code.trim() }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? (language === "fr" ? "Code invalide ou expiré." : "The code is invalid or expired."));
      await playSuccessSoundBeforeNavigation();
      try { window.sessionStorage.setItem(`softtech-password-reset-code:${tenantSlug}`, code.trim()); } catch { /* The final page lets the user restart verification if needed. */ }
      window.location.assign(resetUrl);
    } catch (caught) { setError(caught instanceof Error ? caught.message : (language === "fr" ? "Vérifiez votre connexion et réessayez." : "Check your connection and try again.")); }
    finally { setBusy(false); }
  }

  async function resetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${api}/v1/auth/school/password-reset/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, email: email.trim(), code: code.trim(), newPassword: password }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? (language === "fr" ? "Code invalide ou expiré." : "The code is invalid or expired."));
      playSuccessSound();
      try { window.sessionStorage.removeItem(`softtech-password-reset:${tenantSlug}`); window.sessionStorage.removeItem(`softtech-password-reset-code:${tenantSlug}`); } catch { /* No saved recovery details to clear. */ }
      setNotice(result.message ?? (language === "fr" ? "Mot de passe réinitialisé. Connectez-vous avec le nouveau mot de passe." : "Password reset complete. Sign in with your new password."));
      setCode(""); setPassword("");
    } catch (caught) { setError(caught instanceof Error ? caught.message : (language === "fr" ? "Vérifiez votre connexion et réessayez." : "Check your connection and try again.")); }
    finally { setBusy(false); }
  }

  return <main className="password-recovery-shell">
    <section className="password-recovery-brand"><a className="ref-brand" href="/"><img src="/logo-b.svg" alt="" /><span><strong>SoftTech SMS</strong><small>School Management System</small></span></a><div><h1>{language === "fr" ? "Récupérez l’accès à votre compte" : "Get back into your account"}<span>.</span></h1><p>{language === "fr" ? "Un processus sécurisé pour protéger votre espace scolaire." : "A secure recovery flow that protects your school workspace."}</p></div><img src="/reference/school-image-placeholder.svg" className="hero-photo" alt="School campus" /></section>
    <section className="password-recovery-panel"><article className="password-recovery-card">
      <div className="password-recovery-top"><a className="text-link" href={signInUrl}>← {language === "fr" ? "Retour à la connexion" : "Back to sign in"}</a><label className="locale-picker"><select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value as "en" | "fr")}><option value="en">English</option><option value="fr">Français</option></select></label></div>
      <h2>{step === "request" ? (language === "fr" ? "Mot de passe oublié ?" : "Forgot your password?") : step === "verify" ? (language === "fr" ? "Vérifier le code" : "Verify your code") : (language === "fr" ? "Choisir un nouveau mot de passe" : "Choose a new password")}</h2>
      <p className="password-recovery-copy">{step === "request" ? (language === "fr" ? "Nous enverrons un code de vérification à l’adresse associée à votre compte enseignant." : "We’ll send a verification code to the email address on your teacher account.") : step === "verify" ? (language === "fr" ? "Saisissez le code à 6 chiffres envoyé à votre adresse e-mail." : "Enter the 6 digit code sent to your email address.") : (language === "fr" ? "Votre code a été vérifié. Choisissez un mot de passe d’au moins 12 caractères." : "Your code has been verified. Choose a password with at least 12 characters.")}</p>
      {error && <p className="signin-error" role="alert">{error}</p>}{notice && <p className="activation-success" role="status">{notice}</p>}
      {step === "request" ? <form className="signin-form password-recovery-form" onSubmit={(event) => void requestCode(event)}><label>{language === "fr" ? "Adresse e-mail de l’enseignant" : "Teacher email address"}<input autoFocus required type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder={language === "fr" ? "nom@établissement.cm" : "name@school.org"} /></label><button className="primary-button" type="submit" disabled={busy}>{busy ? (language === "fr" ? "Envoi…" : "Sending…") : (language === "fr" ? "Envoyer le code" : "Send verification code")}</button></form> : step === "verify" ? <><p className="password-recovery-email">{email || (language === "fr" ? "Adresse saisie à l’étape précédente" : "Email from the previous step")}</p><form className="signin-form password-recovery-form" onSubmit={(event) => void verifyCode(event)}><label>{language === "fr" ? "Code à 6 chiffres" : "6 digit code"}<input autoFocus required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></label><button className="primary-button" type="submit" disabled={busy || !email || code.length !== 6}>{busy ? (language === "fr" ? "Vérification…" : "Verifying…") : (language === "fr" ? "Vérifier le code" : "Verify code")}</button></form></> : notice ? <a className="primary-button recovery-success-link" href={signInUrl}>{language === "fr" ? "Se connecter" : "Sign in"}</a> : !email || !code ? <><p className="password-recovery-email">{language === "fr" ? "Aucun code vérifié n’a été trouvé. Recommencez la récupération." : "No verified code was found. Restart the recovery flow."}</p><a className="primary-button recovery-success-link" href={`/s/${encodeURIComponent(tenantSlug)}/forgot-password?lang=${language}`}>{language === "fr" ? "Demander un nouveau code" : "Request a new code"}</a></> : <><p className="password-recovery-email">{email}</p><form className="signin-form password-recovery-form" onSubmit={(event) => void resetPassword(event)}><label>{language === "fr" ? "Nouveau mot de passe" : "New password"}<input autoFocus required type="password" autoComplete="new-password" minLength={12} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={language === "fr" ? "12 caractères minimum" : "At least 12 characters"} /></label><button className="primary-button" type="submit" disabled={busy}>{busy ? (language === "fr" ? "Réinitialisation…" : "Resetting…") : (language === "fr" ? "Réinitialiser le mot de passe" : "Reset password")}</button></form></>}
      {step === "verify" && !notice && <p className="password-recovery-secondary">{language === "fr" ? "Vous n’avez pas reçu le code ?" : "Didn’t receive the code?"} <a href={`/s/${encodeURIComponent(tenantSlug)}/forgot-password?lang=${language}`}>{language === "fr" ? "Renvoyer le code" : "Send another code"}</a></p>}
    </article></section>
  </main>;
}
