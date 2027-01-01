"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { playSuccessSound } from "../../../../lib/success-sound";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronLeft as PreviousIcon, ChevronRight, Eye, EyeOff, Search, X } from "lucide-react";
import { CAMEROON_LOCALITIES, CAMEROON_REGIONS, CAMEROON_SUBDIVISIONS, getCameroonRegionName, getCameroonSubdivisionName } from "@academy/domain-shared";

type Institution = { slug: string; name: string; code: string; town: string; region: string };
const signInRoles = [
  { value: "SCHOOL_ADMIN", en: "School administrator", fr: "Administrateur" },
  { value: "PRINCIPAL", en: "Principal", fr: "Proviseur" },
  { value: "EXAM_OFFICER", en: "Examination officer", fr: "Responsable des examens" },
  { value: "TEACHER", en: "Teacher", fr: "Enseignant" },
  { value: "BURSAR", en: "Bursar", fr: "Comptable" },
  { value: "PARENT", en: "Parent", fr: "Parent" },
] as const;
const demoPassword = "SoftTechDemo2026!";
const demoTenantSlug = "mount-horizon-college";
const demoRoles = [
  { label: "School administrator", email: "administrator@softtech.local" },
  { label: "Principal", email: "principal@softtech.local" },
  { label: "Examination officer", email: "exams@softtech.local" },
  { label: "Teacher", email: "teacher@softtech.local" },
  { label: "Bursar", email: "bursar@softtech.local" },
  { label: "Parent", email: "parent@softtech.local" },
] as const;
const schoolLogo = (_code: string) => "/reference/school-logo-placeholder.svg";

export function SignInForm({ tenantSlug, marketingUrl, schoolUrl, institution, demoStart, activationComplete }: { tenantSlug: string; marketingUrl: string; schoolUrl: string; institution: Institution | null; demoStart: boolean; activationComplete?: boolean }) {
  const router = useRouter();
  const [selectedInstitution, setSelectedInstitution] = useState(institution);
  const [selectedSlug, setSelectedSlug] = useState(tenantSlug);
  const [finderOpen, setFinderOpen] = useState(false);
  const finderDialogRef = useRef<HTMLElement>(null);
  const finderReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const [finderQuery, setFinderQuery] = useState("");
  const [finderTown, setFinderTown] = useState("");
  const [finderRegion, setFinderRegion] = useState("");
  const [finderSubdivision, setFinderSubdivision] = useState("");
  const [townOpen, setTownOpen] = useState(false);
  const [finderItems, setFinderItems] = useState<Institution[]>([]);
  const [finderPage, setFinderPage] = useState(1);
  const [finderAttempt, setFinderAttempt] = useState(0);
  const [finderPages, setFinderPages] = useState(1);
  const [finderState, setFinderState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("");
  const [locale, setLocale] = useState<"en" | "fr">("en");
  const [demoRole, setDemoRole] = useState<(typeof demoRoles)[number]["email"]>(demoRoles[0].email);
  useEffect(() => { if (demoStart && selectedSlug === "mount-horizon-college" && process.env.NODE_ENV !== "production") void submitCredentials(demoRole, demoPassword, selectedSlug); }, [demoStart, selectedSlug]);
  useEffect(() => {
    if (!finderOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setFinderState("loading");
      try {
        const url = new URL(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"}/v1/public/institutions`);
        if (finderQuery.trim()) url.searchParams.set("query", finderQuery.trim());
        if (finderTown.trim()) url.searchParams.set("town", finderTown.trim());
        if (finderRegion) url.searchParams.set("region", finderRegion);
        if (finderSubdivision) url.searchParams.set("division", finderSubdivision);
        url.searchParams.set("page", String(finderPage)); url.searchParams.set("pageSize", "6");
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Directory unavailable");
        const result = await response.json() as { data: Institution[]; pagination: { totalPages: number } };
        setFinderItems(result.data); setFinderPages(Math.max(1, result.pagination.totalPages)); setFinderState("ready");
      } catch (caught) { if (!(caught instanceof DOMException && caught.name === "AbortError")) setFinderState("error"); }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [finderOpen, finderQuery, finderTown, finderRegion, finderSubdivision, finderPage, finderAttempt]);
  useEffect(() => {
    if (!finderOpen) return;
    const dialog = finderDialogRef.current;
    if (!dialog) return;
    const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) => !element.hasAttribute("aria-hidden"));
    focusable()[0]?.focus();
    function onDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setFinderOpen(false);
        window.requestAnimationFrame(() => { if (finderReturnFocusRef.current?.isConnected) finderReturnFocusRef.current.focus(); });
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onDialogKeyDown);
    return () => document.removeEventListener("keydown", onDialogKeyDown);
  }, [finderOpen]);
  const t = locale === "en" ? { home: "Back to home", welcome: "Welcome back", subtitle: "Choose your institution and sign in securely.", email: "Email address", password: "Password", signIn: "Sign in", signing: "Signing in…", change: "Change institution", find: "Find my institution", findPrompt: "Search by institution name, town, or code", previous: "Previous", next: "Next", retry: "Try again", searchPlaceholder: "Search institutions…", region: "Region", allRegions: "All regions", town: "Town", allTowns: "All towns", directoryError: "Institution directory is unavailable.", page: "Page", of: "of", demo: "Choose a role to continue", demoSub: "Select a school account to open its role-specific workspace.", tryDemo: "Continue as role", offer: "Not registered?", offerLink: "Request introductory offer", unavailable: "This institution is not available in the public directory." } : { home: "Accueil", welcome: "Bienvenue", subtitle: "Choisissez votre établissement et connectez-vous en toute sécurité.", email: "Adresse e-mail", password: "Mot de passe", signIn: "Se connecter", signing: "Connexion…", change: "Changer d’établissement", find: "Trouver mon établissement", findPrompt: "Rechercher par établissement, ville ou code", previous: "Précédent", next: "Suivant", retry: "Réessayer", searchPlaceholder: "Rechercher un établissement…", region: "Région", allRegions: "Toutes les régions", town: "Ville", allTowns: "Toutes les villes", directoryError: "Le répertoire des établissements est indisponible.", page: "Page", of: "sur", demo: "Choisissez un rôle", demoSub: "Sélectionnez un compte scolaire pour ouvrir son espace selon son rôle.", tryDemo: "Continuer avec ce rôle", offer: "Pas encore inscrit ?", offerLink: "Demander une offre de lancement", unavailable: "Cet établissement n’est pas disponible dans le répertoire public." };
  const selectedRegionCode = CAMEROON_REGIONS.find((region) => region.en === finderRegion)?.code;
  const selectedSubdivisionCode = CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === finderSubdivision)?.code;
  const subdivisionOptions = CAMEROON_SUBDIVISIONS.filter((subdivision) => !selectedRegionCode || subdivision.regionCode === selectedRegionCode);
  const normalizedTown = finderTown.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const townOptions = CAMEROON_LOCALITIES.filter((locality) => (!selectedRegionCode || locality.regionCode === selectedRegionCode) && (!selectedSubdivisionCode || locality.subdivisionCode === selectedSubdivisionCode)).filter((locality) => !normalizedTown || `${locality.en} ${locality.fr}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(normalizedTown));

  async function submitCredentials(nextEmail: string, nextPassword: string, targetTenantSlug = selectedSlug, expectedRole = role) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug: targetTenantSlug, email: nextEmail, password: nextPassword }) });
      const payload = await response.json() as { message?: string; error?: { message?: string }; member?: { role?: string } };
      if (!response.ok) throw new Error(payload.message ?? payload.error?.message ?? "Sign-in failed. Check the details and try again.");
      if (expectedRole && payload.member?.role !== expectedRole) {
        await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
        throw new Error(locale === "fr" ? "Le rôle sélectionné ne correspond pas à ce compte." : "The selected role does not match this account.");
      }
      playSuccessSound();
      router.push(`/s/${encodeURIComponent(targetTenantSlug)}/dashboard`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedInstitution) { setError(locale === "en" ? "Choose your institution before signing in." : "Choisissez votre établissement avant de vous connecter."); return; }
    if (!role) { setError(locale === "en" ? "Select your role before signing in." : "Sélectionnez votre rôle avant de vous connecter."); return; }
    if (!email.trim()) { setError(locale === "en" ? "Enter your email address." : "Saisissez votre adresse e-mail."); return; }
    if (!password) { setError(locale === "en" ? "Enter your password." : "Saisissez votre mot de passe."); return; }
    void submitCredentials(email, password);
  }

  function chooseFinderTown(locality: (typeof CAMEROON_LOCALITIES)[number]) {
    setFinderTown(locality.en);
    setFinderRegion(getCameroonRegionName(locality.regionCode, "en"));
    setFinderSubdivision(getCameroonSubdivisionName(locality.subdivisionCode, "en"));
    setFinderPage(1);
    setTownOpen(false);
  }

  function chooseInstitution(item: Institution) { setSelectedInstitution(item); setSelectedSlug(item.slug); setFinderOpen(false); setError(""); }
  function closeFinder() {
    setFinderOpen(false);
    window.requestAnimationFrame(() => { if (finderReturnFocusRef.current?.isConnected) finderReturnFocusRef.current.focus(); });
  }

  return <div className="login-card"><div className="login-card-top"><a className="text-link" href={marketingUrl}><ChevronLeft size={15} />{t.home}</a><label className="locale-picker"><select aria-label="Language" value={locale} onChange={(event) => setLocale(event.target.value as "en" | "fr")}><option value="en">English</option><option value="fr">Français</option></select><ChevronDown size={14} /></label></div><h2>{t.welcome}</h2><p className="signin-subtitle">{t.subtitle}</p>{activationComplete && <p className="activation-success" role="status">Your school administrator account is active. Sign in with your new password.</p>}{error && <p className="signin-error" role="alert">{error}</p>}
    {selectedInstitution ? <div className="selected-choice"><div className="identity-row"><span className="school-crest"><img src={schoolLogo(selectedInstitution.code)} alt="" /></span><span><strong>{selectedInstitution.name}</strong><small>{selectedInstitution.town} · {selectedInstitution.region} · {selectedInstitution.code}</small></span></div><button className="outline-button" type="button" onClick={(event) => { finderReturnFocusRef.current = event.currentTarget; setFinderOpen(true); setFinderPage(1); }}>{t.change}</button></div> : <>{tenantSlug && <p className="signin-error" role="status">{t.unavailable}</p>}<button type="button" className="institution-search-trigger" aria-label={t.find} aria-haspopup="dialog" aria-expanded={finderOpen} onClick={(event) => { finderReturnFocusRef.current = event.currentTarget; setFinderOpen(true); setFinderPage(1); }}><Search size={19} /><span>{t.findPrompt}</span><ChevronRight size={19} /></button></>}
    <form className="signin-form" onSubmit={submit}>
      <label>{locale === "en" ? "Role" : "Rôle"}<span className="signin-select-wrap"><select value={role} onChange={(event) => setRole(event.target.value)}><option value="">{locale === "en" ? "Select your role" : "Sélectionnez votre rôle"}</option>{signInRoles.map((item) => <option key={item.value} value={item.value}>{locale === "en" ? item.en : item.fr}</option>)}</select><ChevronDown size={17} aria-hidden="true" /></span></label>
      <label>{t.email}<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" placeholder={locale === "en" ? "name@example.com" : "nom@exemple.com"} maxLength={254} /></label>
      <label>{t.password}<span className="password-input-wrap"><input value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder={locale === "en" ? "Enter your password" : "Saisissez votre mot de passe"} maxLength={200} /><button type="button" className="password-toggle" aria-label={showPassword ? (locale === "en" ? "Hide password" : "Masquer le mot de passe") : (locale === "en" ? "Show password" : "Afficher le mot de passe")} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
      {!selectedInstitution && <p className="signin-prerequisite">{locale === "en" ? "Choose your institution before signing in." : "Choisissez votre établissement avant de vous connecter."}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? t.signing : t.signIn}</button>
    </form>
    {selectedInstitution && <p className="password-recovery-link"><a href={`/s/${encodeURIComponent(selectedSlug)}/forgot-password?lang=${locale}`}>{locale === "en" ? "Forgot password?" : "Mot de passe oublié ?"}</a></p>}
    {selectedInstitution?.slug === demoTenantSlug && <aside className="demo-access"><strong>{t.demo}</strong><p>{t.demoSub}</p><label className="demo-role-label">{locale === "en" ? "Choose a role" : "Choisissez un rôle"}<select aria-label={locale === "en" ? "School role" : "Rôle scolaire"} value={demoRole} onChange={(event) => setDemoRole(event.target.value as (typeof demoRoles)[number]["email"])}>{demoRoles.map((role) => <option key={role.email} value={role.email}>{role.label}</option>)}</select></label><button type="button" className="outline-button" disabled={busy} onClick={() => void submitCredentials(demoRole, demoPassword, demoTenantSlug)}>{busy ? t.signing : t.tryDemo}<ArrowRight size={16} /></button></aside>}<p className="offer-note">{t.offer} <a href={`${marketingUrl}#contact`}>{t.offerLink}</a></p>
    {finderOpen && <div className="modal-root" onMouseDown={(event) => { if (event.target === event.currentTarget) closeFinder(); }}><section ref={finderDialogRef} className="modal finder-modal" role="dialog" aria-modal="true" aria-labelledby="signin-finder-title"><header className="finder-head"><div><h2 id="signin-finder-title">{t.find}</h2><p>{t.findPrompt}</p></div><button type="button" className="close-button" aria-label="Close institution search" onClick={closeFinder}><X size={20} /></button></header><label className="finder-input"><Search size={18} /><input autoFocus aria-label="Search institutions" placeholder={t.searchPlaceholder} value={finderQuery} onChange={(event) => { setFinderQuery(event.target.value); setFinderPage(1); }} /></label><div className="finder-filters"><label>{t.region}<select value={finderRegion} onChange={(event) => { const nextRegion = event.target.value; const nextCode = CAMEROON_REGIONS.find((region) => region.en === nextRegion)?.code; const currentTown = CAMEROON_LOCALITIES.find((locality) => locality.en.toLowerCase() === finderTown.trim().toLowerCase() || locality.fr.toLowerCase() === finderTown.trim().toLowerCase()); const currentSubdivision = CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === finderSubdivision); setFinderRegion(nextRegion); if (!nextCode || currentSubdivision?.regionCode !== nextCode) setFinderSubdivision(""); if (!nextCode && currentTown || nextCode && currentTown && currentTown.regionCode !== nextCode) setFinderTown(""); setFinderPage(1); setTownOpen(false); }}><option value="">{t.allRegions}</option>{CAMEROON_REGIONS.map((region) => <option key={region.code} value={region.en}>{locale === "en" ? region.en : region.fr}</option>)}</select></label><label>{locale === "en" ? "Subdivision" : "Département"}<select value={finderSubdivision} onChange={(event) => { const nextSubdivision = CAMEROON_SUBDIVISIONS.find((subdivision) => subdivision.en === event.target.value); setFinderSubdivision(nextSubdivision?.en ?? ""); if (nextSubdivision) setFinderRegion(getCameroonRegionName(nextSubdivision.regionCode, "en")); const currentTown = CAMEROON_LOCALITIES.find((locality) => locality.en.toLowerCase() === finderTown.trim().toLowerCase() || locality.fr.toLowerCase() === finderTown.trim().toLowerCase()); if (nextSubdivision && currentTown && currentTown.subdivisionCode !== nextSubdivision.code) setFinderTown(""); setFinderPage(1); setTownOpen(false); }}><option value="">{locale === "en" ? "All subdivisions" : "Tous les départements"}</option>{subdivisionOptions.map((subdivision) => <option key={subdivision.code} value={subdivision.en}>{locale === "en" ? subdivision.en : subdivision.fr}</option>)}</select></label><label className="town-picker-label">{t.town}<span className="town-picker"><input role="combobox" aria-label={t.town} aria-autocomplete="list" aria-expanded={townOpen} aria-controls="institution-town-options" value={finderTown} onFocus={() => setTownOpen(true)} onBlur={() => window.setTimeout(() => setTownOpen(false), 120)} onChange={(event) => { setFinderTown(event.target.value); setFinderPage(1); setTownOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setTownOpen(false); if (event.key === "Enter" && townOpen && townOptions[0]) { event.preventDefault(); chooseFinderTown(townOptions[0]); } }} placeholder={t.allTowns} /><button type="button" aria-label={locale === "en" ? "Show towns" : "Afficher les villes"} aria-expanded={townOpen} onMouseDown={(event) => event.preventDefault()} onClick={() => setTownOpen((open) => !open)}><ChevronDown size={16} aria-hidden="true" /></button>{townOpen && townOptions.length > 0 && <div className="town-options" id="institution-town-options" role="listbox">{townOptions.map((locality) => <button key={`${locality.regionCode}-${locality.en}`} type="button" role="option" aria-selected={finderTown === locality.en} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseFinderTown(locality)}><span>{locale === "en" ? locality.en : locality.fr}</span><small>{locale === "en" ? getCameroonSubdivisionName(locality.subdivisionCode, "en") : getCameroonSubdivisionName(locality.subdivisionCode, "fr")}</small></button>)}</div>}</span></label></div><div className="school-list" aria-live="polite" aria-busy={finderState === "loading"}>{finderState === "loading" && <div className="result-skeleton-list" role="status" aria-label={locale === "fr" ? "Chargement des établissements" : "Loading schools"}>{[0, 1, 2].map((row) => <div className="result-skeleton" key={row} aria-hidden="true"><i/><span><b/><small/></span></div>)}</div>}{finderState === "error" && <p className="directory-message" role="alert">{t.directoryError} <button type="button" className="finder-retry" onClick={() => setFinderAttempt((value) => value + 1)}>{t.retry}</button></p>}{finderState === "ready" && !finderItems.length && <p className="directory-message">{locale === "fr" ? "Aucun établissement trouvé." : "No institutions found."}</p>}{finderItems.map((item) => <button key={item.slug} type="button" className="finder-option" onClick={() => chooseInstitution(item)}><span className="option-crest"><img src={schoolLogo(item.code)} alt="" /></span><span className="option-copy"><strong>{item.name}</strong><small>{item.town} · {item.region} · {item.code}</small></span><span className="finder-chevron">›</span></button>)}</div><nav className="finder-pagination" aria-label="Institution pages"><button type="button" disabled={finderPage <= 1} onClick={() => setFinderPage((value) => value - 1)}><PreviousIcon size={16}/>{t.previous}</button><span>{t.page} {finderPage} {t.of} {finderPages}</span><button type="button" disabled={finderPage >= finderPages} onClick={() => setFinderPage((value) => value + 1)}>{t.next}<ChevronRight size={16}/></button></nav></section></div>}
  </div>;
}
