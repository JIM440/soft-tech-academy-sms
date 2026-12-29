"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronLeft as PreviousIcon, ChevronRight, Globe2, Search, SlidersHorizontal, X } from "lucide-react";

type Institution = { slug: string; name: string; code: string; town: string; region: string };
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
const schoolLogo = (code: string) => `/reference/school-${Math.min(4, Math.max(1, Number(code.match(/\d+$/)?.[0]?.slice(-1)) || 1))}.png`;

export function SignInForm({ tenantSlug, marketingUrl, schoolUrl, institution, demoStart, activationComplete }: { tenantSlug: string; marketingUrl: string; schoolUrl: string; institution: Institution | null; demoStart: boolean; activationComplete?: boolean }) {
  const router = useRouter();
  const [selectedInstitution, setSelectedInstitution] = useState(institution);
  const [selectedSlug, setSelectedSlug] = useState(tenantSlug);
  const [finderOpen, setFinderOpen] = useState(false);
  const [finderQuery, setFinderQuery] = useState("");
  const [finderTown, setFinderTown] = useState("");
  const [finderRegion, setFinderRegion] = useState("");
  const [finderItems, setFinderItems] = useState<Institution[]>([]);
  const [finderPage, setFinderPage] = useState(1);
  const [finderPages, setFinderPages] = useState(1);
  const [finderState, setFinderState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        url.searchParams.set("page", String(finderPage)); url.searchParams.set("pageSize", "6");
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Directory unavailable");
        const result = await response.json() as { data: Institution[]; pagination: { totalPages: number } };
        setFinderItems(result.data); setFinderPages(Math.max(1, result.pagination.totalPages)); setFinderState("ready");
      } catch (caught) { if (!(caught instanceof DOMException && caught.name === "AbortError")) setFinderState("error"); }
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [finderOpen, finderQuery, finderTown, finderRegion, finderPage]);
  const t = locale === "en" ? { home: "Back to home", welcome: "Welcome back", subtitle: "Choose your institution and sign in securely.", email: "Email address", password: "Password", signIn: "Sign in", signing: "Signing in…", change: "Change institution", find: "Find my institution", demo: "Choose a role to continue", demoSub: "Select a school account to open its role-specific workspace.", tryDemo: "Continue as role", offer: "Not registered?", offerLink: "Request introductory offer", unavailable: "This institution is not available in the public directory." } : { home: "Accueil", welcome: "Bienvenue", subtitle: "Choisissez votre établissement et connectez-vous en toute sécurité.", email: "Adresse e-mail", password: "Mot de passe", signIn: "Se connecter", signing: "Connexion…", change: "Changer d’établissement", find: "Trouver mon établissement", demo: "Choisissez un rôle", demoSub: "Sélectionnez un compte scolaire pour ouvrir son espace selon son rôle.", tryDemo: "Continuer avec ce rôle", offer: "Pas encore inscrit ?", offerLink: "Demander une offre de lancement", unavailable: "Cet établissement n’est pas disponible dans le répertoire public." };

  async function submitCredentials(nextEmail: string, nextPassword: string, targetTenantSlug = selectedSlug) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug: targetTenantSlug, email: nextEmail, password: nextPassword }) });
      const payload = await response.json() as { message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.message ?? payload.error?.message ?? "Sign-in failed. Check the details and try again.");
      router.push(`/s/${encodeURIComponent(targetTenantSlug)}/dashboard`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCredentials(email, password);
  }

  function chooseInstitution(item: Institution) { setSelectedInstitution(item); setSelectedSlug(item.slug); setFinderOpen(false); setEmail(""); setPassword(""); setError(""); }

  return <div className="login-card"><div className="login-card-top"><a className="text-link" href={marketingUrl}><ChevronLeft size={15} />{t.home}</a><label className="locale-picker"><Globe2 size={16} /><select aria-label="Language" value={locale} onChange={(event) => setLocale(event.target.value as "en" | "fr")}><option value="en">English</option><option value="fr">Français</option></select><ChevronDown size={14} /></label></div><h2>{t.welcome}</h2><p className="signin-subtitle">{t.subtitle}</p>{activationComplete && <p className="activation-success" role="status">Your school administrator account is active. Sign in with your new password.</p>}{error && <p className="signin-error" role="alert">{error}</p>}
    {selectedInstitution ? <><div className="selected-choice"><div className="identity-row"><span className="school-crest"><img src={schoolLogo(selectedInstitution.code)} alt="" /></span><span><strong>{selectedInstitution.name}</strong><small>{selectedInstitution.town} · {selectedInstitution.region} · {selectedInstitution.code}</small></span></div><button className="outline-button" type="button" onClick={() => { setFinderOpen(true); setFinderPage(1); }}>{t.change}</button></div><form className="signin-form" onSubmit={submit}><label>{t.email}<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" required maxLength={254} /></label><label>{t.password}<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" required maxLength={200} /></label><button className="primary-button" type="submit" disabled={busy}>{busy ? t.signing : t.signIn}</button></form></> : <><p className="signin-error" role="status">{t.unavailable}</p><button type="button" className="primary-button find-link" onClick={() => setFinderOpen(true)}>{t.find}<ArrowRight size={16} /></button></>}
    <aside className="demo-access"><strong>{t.demo}</strong><p>{t.demoSub}</p><label className="demo-role-label">{locale === "en" ? "Choose a role" : "Choisissez un rôle"}<select aria-label={locale === "en" ? "School role" : "Rôle scolaire"} value={demoRole} onChange={(event) => setDemoRole(event.target.value as (typeof demoRoles)[number]["email"])}>{demoRoles.map((role) => <option key={role.email} value={role.email}>{role.label}</option>)}</select></label><button type="button" className="outline-button" disabled={busy} onClick={() => void submitCredentials(demoRole, demoPassword, demoTenantSlug)}>{busy ? t.signing : t.tryDemo}<ArrowRight size={16} /></button></aside><p className="offer-note">{t.offer} <a href={`${marketingUrl}#contact`}>{t.offerLink}</a></p>
    {finderOpen && <div className="modal-root" onMouseDown={(event) => { if (event.target === event.currentTarget) setFinderOpen(false); }}><section className="modal finder-modal" role="dialog" aria-modal="true" aria-labelledby="signin-finder-title"><header className="finder-head"><div><h2 id="signin-finder-title">{t.find}</h2><p>Search by institution name, town, or code.</p></div><button type="button" className="close-button" aria-label="Close institution search" onClick={() => setFinderOpen(false)}><X size={20} /></button></header><label className="finder-input"><Search size={18} /><input autoFocus aria-label="Search institutions" placeholder="Search institutions…" value={finderQuery} onChange={(event) => { setFinderQuery(event.target.value); setFinderPage(1); }} /></label><div className="finder-filters"><label>Region<select value={finderRegion} onChange={(event) => { setFinderRegion(event.target.value); setFinderPage(1); }}><option value="">All regions</option><option>South-West</option><option>Littoral</option><option>Centre</option><option>West</option></select></label><label>Town<input value={finderTown} onChange={(event) => { setFinderTown(event.target.value); setFinderPage(1); }} placeholder="All towns" /></label><SlidersHorizontal size={17} aria-hidden="true" /></div><div className="school-list" aria-live="polite" aria-busy={finderState === "loading"}>{finderState === "loading" && <div className="result-skeleton"/>}{finderState === "error" && <p className="directory-message" role="alert">Institution directory is unavailable. Try again.</p>}{finderState === "ready" && !finderItems.length && <p className="directory-message">No institutions found.</p>}{finderItems.map((item) => <button key={item.slug} type="button" className="finder-option" onClick={() => chooseInstitution(item)}><span className="option-crest"><img src={schoolLogo(item.code)} alt="" /></span><span className="option-copy"><strong>{item.name}</strong><small>{item.town} · {item.region} · {item.code}</small></span><span className="finder-chevron">›</span></button>)}</div><nav className="finder-pagination" aria-label="Institution pages"><button type="button" disabled={finderPage <= 1} onClick={() => setFinderPage((value) => value - 1)}><PreviousIcon size={16}/>{t.home}</button><span>Page {finderPage} of {finderPages}</span><button type="button" disabled={finderPage >= finderPages} onClick={() => setFinderPage((value) => value + 1)}>Next<ChevronRight size={16}/></button></nav></section></div>}
  </div>;
}
