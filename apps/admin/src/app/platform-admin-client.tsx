"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, Check, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Clock3, Eye, EyeOff, FileSearch, Globe2, KeyRound, LogOut, Menu, Search, Settings2, ShieldCheck, X } from "lucide-react";

type Identity = { id: string; fullName: string; email: string; role: "SUPER_ADMIN" | "COMMERCIAL_SUPPORT" | "FINANCE_APPROVER" };
type Institution = { id: string; name: string; code: string; slug: string; town: string; region: string; status: string; listedPublicly: boolean; createdAt: string };
type Offer = { id: string; institutionName: string; contactName: string; email: string; phone: string; town: string; studentCountBand: string; locale: string; status: string; createdAt: string };
type Event = { id: string; action: string; targetType: string; targetId: string | null; createdAt: string; actor: { fullName: string; email: string } | null; metadata?: unknown };
type Overview = { institutions: number; activeInstitutions: number; pendingInstitutions: number; openOffers: number; totalOffers: number; recentActivity: Event[] };
type Health = { api: string; database: string; checkedAt: string };
type Paged<T> = { data: T[]; page: number; pageSize: number; total: number; totalPages: number };
type PageId = "Overview" | "Institutions" | "Offer requests" | "Activity" | "System health" | "Account";

const roleNames: Record<Identity["role"], string> = { SUPER_ADMIN: "Super administrator", COMMERCIAL_SUPPORT: "Commercial & support", FINANCE_APPROVER: "Finance approver" };
const navigation = [
  { id: "Overview" as const, icon: Building2 },
  { id: "Institutions" as const, icon: Globe2 },
  { id: "Offer requests" as const, icon: ClipboardList },
  { id: "Activity" as const, icon: Clock3, superAdminOnly: true },
  { id: "System health" as const, icon: ShieldCheck, superAdminOnly: true },
  { id: "Account" as const, icon: Settings2 },
];
const statuses = ["NEW", "CONTACTED", "QUALIFIED", "DECLINED", "CONVERTED"];
const tenantStatuses = ["PENDING", "ACTIVE", "SUSPENDED", "ARCHIVED"];

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const body = await response.json().catch(() => ({})) as { message?: string; data?: T };
  if (!response.ok) throw new Error(body.message ?? "The platform service could not complete this request.");
  return body as T;
}

function formatDate(value: string) { return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); }

export function PlatformAdminClient() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [mfaSecret, setMfaSecret] = useState("");
  const [mfaUri, setMfaUri] = useState("");
  const [activePage, setActivePage] = useState<PageId>("Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [institutions, setInstitutions] = useState<Paged<Institution> | null>(null);
  const [offers, setOffers] = useState<Paged<Offer> | null>(null);
  const [activity, setActivity] = useState<Paged<Event> | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void getJson<{ data: Identity }>("/api/session").then((result) => setIdentity(result.data)).catch(() => setIdentity(null)).finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (!identity) return;
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (query.trim()) params.set("query", query.trim());
    if (status) params.set("status", status);
    const load = async () => {
      try {
        setError("");
        if (activePage === "Overview") { const result = await getJson<{ data: Overview }>("/api/platform?resource=overview"); if (!cancelled) setOverview(result.data); }
        if (activePage === "Institutions") { const result = await getJson<Paged<Institution>>(`/api/platform?resource=institutions&${params}`); if (!cancelled) setInstitutions(result); }
        if (activePage === "Offer requests") { const result = await getJson<Paged<Offer>>(`/api/platform?resource=offers&${params}`); if (!cancelled) setOffers(result); }
        if (activePage === "Activity") { const result = await getJson<Paged<Event>>(`/api/platform?resource=activity&page=${page}&pageSize=20`); if (!cancelled) setActivity(result); }
        if (activePage === "System health") { const result = await getJson<{ data: Health }>("/api/platform?resource=health"); if (!cancelled) setHealth(result.data); }
      } catch (caught) { if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load platform data."); }
    };
    void load();
    return () => { cancelled = true; };
  }, [activePage, identity, page, query, status]);

  useEffect(() => { document.title = identity ? `${activePage} | Platform administration | SoftTech Academy` : "Platform sign in | SoftTech Academy"; }, [activePage, identity]);

  const visibleNavigation = useMemo(() => navigation.filter((item) => (!item.superAdminOnly || identity?.role === "SUPER_ADMIN") && (item.id !== "Offer requests" || identity?.role !== "FINANCE_APPROVER")), [identity?.role]);
  const initials = identity?.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() ?? "ST";

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, ...(code ? { code } : {}) }), cache: "no-store" });
      const body = await response.json().catch(() => ({})) as { identity?: Identity; code?: string; message?: string };
      if (!response.ok) {
        if (body.code === "MFA_SETUP_REQUIRED") setSetupNeeded(true);
        else if (body.code === "MFA_INVALID") setSetupNeeded(false);
        throw new Error(body.message ?? "Platform sign-in details could not be verified.");
      }
      setIdentity(body.identity ?? null); setSetupNeeded(false); setMfaSecret(""); setCode(""); setPassword(""); setActivePage("Overview");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }

  async function enrollMfa() {
    setBusy(true); setError("");
    try {
      const result = await getJson<{ secret: string; otpauthUri: string }>("/api/session/mfa-setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      setMfaSecret(result.secret); setMfaUri(result.otpauthUri); setSetupNeeded(false); setError("");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to prepare authenticator setup."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    try { await fetch("/api/session", { method: "DELETE", cache: "no-store" }); setIdentity(null); setActivePage("Overview"); setConfirmSignOut(false); setOverview(null); }
    finally { setBusy(false); }
  }

  async function updateOffer(item: Offer, nextStatus: string) {
    setBusy(true); setError("");
    try {
      await getJson(`/api/platform?resource=offers&id=${encodeURIComponent(item.id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: nextStatus }) });
      setNotice(`Offer request updated: ${item.institutionName}`); setPage(1);
      const result = await getJson<Paged<Offer>>(`/api/platform?resource=offers&page=${page}&pageSize=10${query ? `&query=${encodeURIComponent(query)}` : ""}${status ? `&status=${status}` : ""}`); setOffers(result);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to update offer request."); }
    finally { setBusy(false); window.setTimeout(() => setNotice(""), 3000); }
  }

  if (checkingSession) return <main className="admin-loading"><span className="loading-mark">S</span><p>Opening platform workspace…</p></main>;
  if (!identity) return <main className="auth-shell"><section className="auth-brand-panel"><a className="platform-brand" href="http://localhost:3000/"><img className="brand-logo" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>Platform operations</small></span></a><div className="auth-brand-copy"><span className="auth-kicker"><ShieldCheck size={15} /> PLATFORM ACCESS</span><h1>Run the platform with clarity.</h1><p>Review institutions, introductory requests and operational activity from one secure workspace.</p><div className="platform-lines"><span /><span /><span /></div></div><small className="auth-footnote">Separate from every school workspace.</small></section><section className="auth-form-side"><div className="auth-form-wrap"><span className="mobile-brand"><img className="brand-logo" src="/logo-b.svg" alt=""/><strong>SoftTech Academy</strong></span><a className="back-home" href="http://localhost:3000/"><ChevronLeft size={16} />Back to SoftTech Academy</a><div className="auth-heading"><span className="auth-icon"><KeyRound size={18} /></span><p className="eyebrow">PLATFORM OPERATOR</p><h2>Sign in</h2><p>Use your platform account credentials. No institution selection is needed.</p></div>{error && <div className="auth-error" role="alert">{error}</div>}<form className="platform-login" onSubmit={signIn}><label>Work email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} placeholder="you@softtech.com" /></label><label>Password<span className="password-control"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={200} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>{(mfaSecret || (!setupNeeded && error.includes("authenticator"))) && <label>Authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="6-digit code" /></label>}{mfaSecret && <div className="mfa-setup-card"><strong>Finish authenticator setup</strong><p>Add this key to your authenticator app, then enter the current six-digit code above.</p><code>{mfaSecret}</code><details><summary>Manual setup details</summary><p>Account: {email}</p><p>Type: Time based · 6 digits · 30 second period</p><a href={mfaUri}>Open authenticator link</a></details></div>}{setupNeeded && !mfaSecret && <div className="mfa-setup-card"><strong>Set up your authenticator</strong><p>This platform account requires MFA. Create a one-time setup key, add it to an authenticator app, then return here with the six-digit code.</p><button type="button" className="setup-button" disabled={busy} onClick={() => void enrollMfa()}>{busy ? "Preparing setup…" : "Set up authenticator"}</button></div>}<button className="sign-in-button" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in to platform"}<ArrowRight size={17} /></button></form><p className="secure-note"><ShieldCheck size={15} />MFA-protected platform account</p></div></section></main>;

  return <main className="platform-shell">{menuOpen && <button className="platform-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}<aside className={`platform-sidebar${menuOpen ? " is-open" : ""}`}><a className="platform-brand" href="http://localhost:3000/"><img className="brand-logo" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>Platform operations</small></span></a><div className="platform-env"><span className="env-dot" />Platform workspace</div><p className="nav-label">OPERATIONS</p><nav className="platform-nav" aria-label="Platform navigation">{visibleNavigation.map(({ id, icon: Icon }) => <button key={id} type="button" className={`platform-nav-item${activePage === id ? " active" : ""}`} onClick={() => { setActivePage(id); setPage(1); setQuery(""); setStatus(""); setMenuOpen(false); }} aria-current={activePage === id ? "page" : undefined}><Icon size={18} /><span>{id}</span></button>)}</nav><div className="platform-user"><span className="user-avatar">{initials}</span><span><strong>{identity.fullName}</strong><small>{roleNames[identity.role]}</small></span></div><button className="sidebar-signout" onClick={() => setConfirmSignOut(true)}><LogOut size={16} />Sign out</button></aside>
    <section className="platform-main"><header className="platform-topbar"><div className="topbar-title"><button className="platform-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button><span>Platform</span><ChevronRight size={15} /><strong>{activePage}</strong></div><div className="topbar-account"><span className="secure-live"><span />Secure session</span></div></header><div className="platform-content">{error && <div className="inline-error" role="alert">{error}</div>}{notice && <div className="inline-notice" role="status"><Check size={16} />{notice}</div>}<div className="page-heading"><div><p className="eyebrow">SOFTTECH · OPERATIONS</p><h1>{activePage}</h1><p>{activePage === "Overview" ? "A clear view of institution onboarding and platform activity." : activePage === "Institutions" ? "Review institution status and public directory details." : activePage === "Offer requests" ? "Qualify and track introductory offer enquiries." : activePage === "Activity" ? "Platform sign-ins and operator actions." : activePage === "Account" ? "Your platform identity and security access." : "Current service availability."}</p></div>{activePage === "Overview" && <span className="date-pill">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span>}</div>
      {activePage === "Overview" && <OverviewPage overview={overview} loading={!overview} setActivePage={setActivePage} />}
      {activePage === "Institutions" && <InstitutionsPage data={institutions} query={query} status={status} page={page} setQuery={(value) => { setQuery(value); setPage(1); }} setStatus={(value) => { setStatus(value); setPage(1); }} setPage={setPage} />}
      {activePage === "Offer requests" && <OffersPage data={offers} query={query} status={status} page={page} busy={busy} setQuery={(value) => { setQuery(value); setPage(1); }} setStatus={(value) => { setStatus(value); setPage(1); }} setPage={setPage} updateOffer={updateOffer} />}
      {activePage === "Activity" && <ActivityPage data={activity} page={page} setPage={setPage} />}
      {activePage === "System health" && <HealthPage health={health} />}
      {activePage === "Account" && <AccountPage identity={identity} />}
      <footer className="platform-footer"><span>SoftTech platform administration</span><span>{roleNames[identity.role]} · {identity.email}</span></footer></div></section>
    {confirmSignOut && <div className="dialog-backdrop"><section className="signout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="signout-title"><span className="dialog-symbol"><LogOut size={18} /></span><h2 id="signout-title">Sign out of platform?</h2><p>Your platform session will be closed. Sign back in with your platform credentials to continue.</p><div><button className="cancel-button" onClick={() => setConfirmSignOut(false)}>Cancel</button><button className="danger-button" disabled={busy} onClick={() => void signOut()}>{busy ? "Signing out…" : "Sign out"}</button></div></section></div>}
  </main>;
}

function OverviewPage({ overview, loading, setActivePage }: { overview: Overview | null; loading: boolean; setActivePage: (page: PageId) => void }) {
  const cards = [
    { label: "Institutions", value: overview?.institutions ?? "—", note: "Registered on platform", icon: Building2 },
    { label: "Active institutions", value: overview?.activeInstitutions ?? "—", note: "Currently operational", icon: Check },
    { label: "Pending review", value: overview?.pendingInstitutions ?? "—", note: "Awaiting activation", icon: Clock3 },
    { label: "Open offer requests", value: overview?.openOffers ?? "—", note: `${overview?.totalOffers ?? 0} total enquiries`, icon: ClipboardList },
  ];
  return <><section className="overview-cards">{cards.map(({ label, value, note, icon: Icon }) => <article className="summary-card" key={label}><div className="summary-top"><span>{label}</span><span className="summary-icon"><Icon size={18} /></span></div><strong>{loading ? "…" : value}</strong><small>{note}</small></article>)}</section><div className="platform-grid"><section className="platform-card"><div className="card-heading"><div><h2>Recent platform activity</h2><p>Latest operator actions</p></div><button className="text-action" onClick={() => setActivePage("Activity")}>View activity <ArrowRight size={15} /></button></div>{overview?.recentActivity?.length ? <div className="activity-list">{overview.recentActivity.map((event) => <ActivityRow event={event} key={event.id} />)}</div> : <div className="empty-state"><span><Clock3 size={20} /></span><strong>{loading ? "Loading activity" : "No platform activity yet"}</strong><p>Sign-ins and operator actions will appear here.</p></div>}</section><section className="platform-card directory-prompt"><span className="prompt-icon"><FileSearch size={20} /></span><p className="eyebrow">INSTITUTION DIRECTORY</p><h2>Keep institution access clear.</h2><p>Review status, location and directory visibility without opening school learner records.</p><button className="text-action" onClick={() => setActivePage("Institutions")}>Open directory <ArrowRight size={15} /></button></section></div></>;
}

function InstitutionsPage({ data, query, status, page, setQuery, setStatus, setPage }: { data: Paged<Institution> | null; query: string; status: string; page: number; setQuery: (value: string) => void; setStatus: (value: string) => void; setPage: (value: number) => void }) {
  return <section className="platform-card table-card"><div className="table-toolbar"><label className="search-control"><Search size={16} /><input aria-label="Search institutions" placeholder="Search by name, code or town" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="filter-control">Status<select aria-label="Filter institution status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{tenantStatuses.map((value) => <option key={value}>{value}</option>)}</select></label></div><div className="table-wrap"><table><thead><tr><th>Institution</th><th>Location</th><th>Status</th><th>Public directory</th><th>Added</th></tr></thead><tbody>{data?.data.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.code} · {item.slug}</small></td><td>{item.town}, {item.region}</td><td><StatusBadge value={item.status} /></td><td>{item.listedPublicly ? "Listed" : "Private"}</td><td>{formatDate(item.createdAt)}</td></tr>)}</tbody></table></div>{!data?.data.length && <div className="empty-state compact"><span><Building2 size={19} /></span><strong>No institutions found</strong><p>Try another search or status filter.</p></div>}<Pager page={page} total={data?.totalPages ?? 1} count={data?.total ?? 0} setPage={setPage} /></section>;
}

function OffersPage({ data, query, status, page, busy, setQuery, setStatus, setPage, updateOffer }: { data: Paged<Offer> | null; query: string; status: string; page: number; busy: boolean; setQuery: (value: string) => void; setStatus: (value: string) => void; setPage: (value: number) => void; updateOffer: (item: Offer, status: string) => void }) {
  return <section className="platform-card table-card"><div className="table-toolbar"><label className="search-control"><Search size={16} /><input aria-label="Search offer requests" placeholder="Search school, contact, town" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="filter-control">Status<select aria-label="Filter offer status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map((value) => <option key={value}>{value}</option>)}</select></label></div><div className="table-wrap"><table><thead><tr><th>Institution and contact</th><th>Location</th><th>School size</th><th>Received</th><th>Request status</th></tr></thead><tbody>{data?.data.map((item) => <tr key={item.id}><td><strong>{item.institutionName}</strong><small>{item.contactName} · {item.email} · {item.phone}</small></td><td>{item.town}</td><td>{item.studentCountBand}</td><td>{formatDate(item.createdAt)}</td><td><select className="status-select" aria-label={`Update ${item.institutionName} request status`} value={item.status} disabled={busy} onChange={(event) => updateOffer(item, event.target.value)}>{statuses.map((value) => <option key={value}>{value}</option>)}</select></td></tr>)}</tbody></table></div>{!data?.data.length && <div className="empty-state compact"><span><ClipboardList size={19} /></span><strong>No offer requests found</strong><p>New introductory enquiries will appear here.</p></div>}<Pager page={page} total={data?.totalPages ?? 1} count={data?.total ?? 0} setPage={setPage} /></section>;
}

function ActivityPage({ data, page, setPage }: { data: Paged<Event> | null; page: number; setPage: (value: number) => void }) { return <section className="platform-card"><div className="card-heading"><div><h2>Operator activity</h2><p>Sign-ins and platform actions with timestamps.</p></div></div>{data?.data.length ? <div className="activity-list">{data.data.map((event) => <ActivityRow event={event} key={event.id} />)}</div> : <div className="empty-state"><span><Clock3 size={20} /></span><strong>No activity recorded</strong><p>Platform activity is logged as operators use the workspace.</p></div>}<Pager page={page} total={data?.totalPages ?? 1} count={data?.total ?? 0} setPage={setPage} /></section>; }

function HealthPage({ health }: { health: Health | null }) { return <div className="health-grid"><section className="health-card"><span className="health-indicator" /><div><strong>Platform API</strong><p>Authenticated platform routes are responding.</p></div><StatusBadge value={health?.api ?? "CHECKING"} /></section><section className="health-card"><span className="health-indicator" /><div><strong>Database</strong><p>Institution and onboarding records are available.</p></div><StatusBadge value={health?.database ?? "CHECKING"} /></section>{health && <p className="health-checked">Last checked {new Date(health.checkedAt).toLocaleString()}</p>}<section className="platform-card health-note"><span className="prompt-icon"><CircleHelp size={20} /></span><h2>Operational boundaries</h2><p>The platform workspace handles institutions, onboarding requests and operator activity. School student, assessment and fee records stay inside each school workspace.</p></section></div>; }

function AccountPage({ identity }: { identity: Identity }) { return <section className="platform-card account-panel"><span className="account-large-avatar">{identity.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span><h2>{identity.fullName}</h2><p>{identity.email}</p><dl><div><dt>Platform role</dt><dd>{roleNames[identity.role]}</dd></div><div><dt>Workspace</dt><dd>SoftTech platform</dd></div><div><dt>Security</dt><dd>Authenticator protected</dd></div></dl><p className="account-help">Platform access is separate from school staff accounts. For credential recovery, use the controlled platform administrator process.</p></section>; }

function ActivityRow({ event }: { event: Event }) { const detail = event.targetType === "PlatformIdentity" ? (event.action === "PLATFORM_SIGN_IN" ? "Signed in to the platform" : "Signed out of the platform") : `${event.targetType} · ${event.targetId ?? "record"}`; return <article className="activity-row"><span className="activity-mark"><Clock3 size={16} /></span><span className="activity-copy"><strong>{event.action.replaceAll("_", " ").toLowerCase()}</strong><small>{event.actor?.fullName ?? "System"} · {detail}</small></span><time>{new Date(event.createdAt).toLocaleString()}</time></article>; }

function StatusBadge({ value }: { value: string }) { return <span className={`status-badge ${value.toLowerCase()}`}>{value.toLowerCase().replaceAll("_", " ")}</span>; }

function Pager({ page, total, count, setPage }: { page: number; total: number; count: number; setPage: (page: number) => void }) { return <div className="pager"><span>{count} records · Page {page} of {total}</span><div><button disabled={page <= 1} aria-label="Previous page" onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button><button disabled={page >= total} aria-label="Next page" onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button></div></div>; }
