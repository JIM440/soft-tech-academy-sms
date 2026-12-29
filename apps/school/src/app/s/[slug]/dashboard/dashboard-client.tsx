"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, BookOpenCheck, Building2, Calculator, Check, ChevronRight, CircleUserRound, ClipboardCheck, CreditCard, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, Plus, Search, Settings2, ShieldCheck, Trash2, UsersRound, X } from "lucide-react";
import { AcademicSetupPanel } from "./academic-setup-panel";

type Session = { data?: { fullName: string; email: string; role: string; mustResetPassword: boolean } };
type Institution = { name: string; code: string; town: string; region: string; crest: string };
type Student = { id: string; matricule: string; name: string; gender: string; className: string };
type Staff = { id: string; name: string; email: string; role: string };
type SchoolClass = { id: string; name: string; level: string };
type Subject = { id: string; code: string; name: string; className: string };
type WorkspaceData = { students: Student[]; staff: Staff[]; classes: SchoolClass[]; subjects: Subject[]; marks: Record<string, number>; fees: Record<string, number>; tuition: number; documents: { id: string; name: string; size: number; mimeType: string; content: string; added: string }[]; requests: { id: string; title: string; status: string; added: string }[]; audit: { id: string; action: string; detail: string; time: string }[]; resultsPublished: boolean; profile: { name: string; code: string; town: string; region: string } };
type Confirmation = { title: string; description: string; actionLabel: string; onConfirm: () => void };

const institutions: Record<string, Institution> = {
  "mount-horizon-college": { name: "Mount Horizon College", code: "BUEA01", town: "Buea", region: "South-West", crest: "/reference/school-1.png" },
  "riverstone-academy": { name: "Riverstone Academy", code: "DOU02", town: "Douala", region: "Littoral", crest: "/reference/school-2.png" },
  "greenfield-bilingual-school": { name: "Greenfield Bilingual School", code: "YAO03", town: "Yaoundé", region: "Centre", crest: "/reference/school-3.png" },
  "pinecrest-learning-centre": { name: "Pinecrest Learning Centre", code: "BAF04", town: "Bafoussam", region: "West", crest: "/reference/school-4.png" },
};
const navigation = [
  { id: "Overview", icon: LayoutDashboard }, { id: "Students", icon: UsersRound }, { id: "Staff", icon: CircleUserRound },
  { id: "Academic setup", icon: BookOpenCheck }, { id: "Marks entry", icon: Calculator }, { id: "Results", icon: ClipboardCheck },
  { id: "Documents", icon: FileText }, { id: "School fees", icon: CreditCard }, { id: "School profile", icon: Building2 },
  { id: "Requests", icon: Activity }, { id: "Audit log", icon: ShieldCheck },
];
const roleLabels: Record<string, string> = { SCHOOL_ADMIN: "School administrator", PRINCIPAL: "Principal", EXAM_OFFICER: "Examination officer", TEACHER: "Teacher", BURSAR: "Bursar", PARENT: "Parent" };
const roleNavigation: Record<string, string[]> = {
  SCHOOL_ADMIN: ["Overview", "Students", "Staff", "Academic setup", "Marks entry", "Results", "Documents", "School fees", "School profile", "Requests", "Audit log"],
  PRINCIPAL: ["Overview", "Students", "Staff", "Academic setup", "Results", "Documents", "School fees", "School profile", "Requests", "Audit log"],
  EXAM_OFFICER: ["Overview", "Students", "Marks entry", "Results", "Documents", "Audit log"],
  TEACHER: ["Overview", "Marks entry", "Results"],
  BURSAR: ["Overview", "Students", "School fees"],
  PARENT: ["Overview", "Results"],
};
const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function createInitialData(institution: Institution): WorkspaceData {
  return { students: [], staff: [], classes: [], subjects: [], marks: {}, fees: {}, tuition: 0, documents: [], requests: [], audit: [], resultsPublished: false, profile: { name: institution.name, code: institution.code, town: institution.town, region: institution.region } };
}

export function DashboardClient({ slug, marketingUrl }: { slug: string; marketingUrl: string }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [view, setView] = useState("Overview");
  const school = institutions[slug] ?? { name: "Your institution", code: "", town: "", region: "", crest: "/logo-b.svg" };
  const [data, setData] = useState<WorkspaceData>(() => createInitialData(school));

  useEffect(() => {
    void fetch("/api/session", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) { router.replace(`/s/${encodeURIComponent(slug)}/sign-in`); return null; }
      return await response.json() as Session;
    }).then((value) => { if (value) setSession(value); }).catch(() => setError("We couldn’t load your account. Try again.")).finally(() => setLoading(false));
  }, [slug, router]);
  useEffect(() => {
    if (!session) return;
    void fetch("/api/school/v1/school-workspace/profile", { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: TenantProfile }; if (response.ok && result.data) setData((current) => ({ ...current, profile: { name: result.data!.name, code: result.data!.code, town: result.data!.town, region: result.data!.region } })); }).catch(() => undefined);
  }, [session]);
  useEffect(() => { if (!menuOpen) return; function handleKey(event: KeyboardEvent) { if (event.key === "Escape") setMenuOpen(false); } document.addEventListener("keydown", handleKey); return () => document.removeEventListener("keydown", handleKey); }, [menuOpen]);

  function log(action: string, detail: string) {
    setData((current) => ({ ...current, audit: [{ id: uid(), action, detail, time: new Date().toISOString() }, ...current.audit].slice(0, 100) }));
  }
  function update(next: (current: WorkspaceData) => WorkspaceData, action: string, detail: string) {
    setData((current) => next(current));
    log(action, detail);
  }
  async function signOut() { await fetch("/api/session", { method: "DELETE" }); router.replace(`/s/${encodeURIComponent(slug)}/sign-in`); }
  const initials = (session?.data?.fullName ?? "ST").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const roleLabel = roleLabels[session?.data?.role ?? ""] ?? "School account";
  const allowedViews = roleNavigation[session?.data?.role ?? ""] ?? roleNavigation.SCHOOL_ADMIN!;
  useEffect(() => { if (session && view !== "Account" && !allowedViews.includes(view)) setView("Overview"); }, [allowedViews, session, view]);
  const roleNav = navigation.filter(({ id }) => allowedViews.includes(id));
  useEffect(() => { if (!session || typeof window === "undefined") return; const requested = new URLSearchParams(window.location.search).get("view"); if (requested && allowedViews.includes(requested)) setView(requested); }, [allowedViews, session]);
  const pageTitle = view === "Overview" ? (session?.data?.role === "PARENT" ? "Family overview" : session?.data?.role === "TEACHER" ? "Teaching overview" : session?.data?.role === "BURSAR" ? "Finance overview" : "School overview") : view === "Account" ? "Account settings" : view;
  useEffect(() => { document.title = `${pageTitle} | ${data.profile.name} | SoftTech SMS`; }, [data.profile.name, pageTitle]);
  const sidebar = <aside className={`workspace-sidebar${menuOpen ? " is-open" : ""}`} aria-label="School workspace navigation">
    <a className="workspace-brand" href={marketingUrl}><img src="/logo-b.svg" alt="" /><span><strong>SoftTech SMS</strong><small>School Management System</small></span></a>
    <div className="workspace-school"><span className="workspace-crest"><img src={school.crest} alt="" /></span><span className="workspace-school-name"><strong>{data.profile.name}</strong><small>{data.profile.code || "School workspace"}</small></span></div>
    <div className="nav-caption">WORKSPACE</div>
    <nav className="workspace-nav">{roleNav.map(({ id, icon: Icon }) => <button type="button" key={id} className={`workspace-nav-item${view === id ? " active" : ""}`} onClick={() => { setView(id); setMenuOpen(false); }} aria-current={view === id ? "page" : undefined}><Icon size={18} strokeWidth={1.9} /><span>{id}</span></button>)}</nav>
    <div className="workspace-profile"><span className="profile-avatar">{initials}</span><span className="profile-copy"><strong>{session?.data?.fullName ?? "School administrator"}</strong><small>{roleLabel}</small></span><button className="icon-quiet" type="button" aria-label="Account settings" onClick={() => { setView("Account"); setMenuOpen(false); }}><Settings2 size={17} /></button></div>
    <button type="button" className="workspace-signout" onClick={() => setConfirmation({ title: "Sign out?", description: "You can sign in again with your school account.", actionLabel: "Sign out", onConfirm: signOut })}><LogOut size={16} />Sign out</button>
  </aside>;

  return <main className="workspace-shell">
    {menuOpen && <button className="workspace-scrim" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}{sidebar}
    <section className="workspace-main">
      <header className="workspace-topbar"><div className="topbar-left"><button className="mobile-menu-button" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button><span className="breadcrumb"><span>Workspace</span><ChevronRight size={15} />{view}</span></div><div className="topbar-actions"><span className="local-status"><span />Active session</span><label className="workspace-language"><span aria-hidden="true">◎</span><select aria-label="Language"><option>English</option><option>Français</option></select></label></div></header>
      <div className="workspace-content">
        {error && <p className="workspace-error" role="alert">{error}</p>}
        {session?.data?.mustResetPassword && <p className="workspace-error" role="alert">Your account is marked for a password reset. Ask an administrator to complete account activation.</p>}
        {view === "Overview" ? <Overview data={data} session={session} school={school} setView={setView} loading={loading} role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Results" ? <ResultWorkflowPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Marks entry" ? <MarkOperationsPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Students" ? <StudentManagementPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Staff" ? <StaffManagementPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Academic setup" ? <AcademicSetupPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "School profile" ? <SchoolProfilePanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Audit log" ? <AuditPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "School fees" ? <SchoolFeesPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Requests" ? <SchoolRequestsPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : view === "Documents" ? <SchoolDocumentsPanel role={session?.data?.role ?? "SCHOOL_ADMIN"} /> : <WorkspaceSection view={view} data={data} setData={setData} update={update} log={log} session={session} askConfirm={(next) => setConfirmation(next)} />}
        <footer className="workspace-footer"><span>SoftTech School Management System</span><span>{data.profile.name} · {data.profile.code}</span></footer>
      </div>
    </section>
    {confirmation && <ConfirmationDialog confirmation={confirmation} onCancel={() => setConfirmation(null)} onConfirm={() => { const action = confirmation.onConfirm; setConfirmation(null); action(); }} />}
  </main>;
}

type ResultRunRow = { id: string; status: string; version?: number; submittedAt?: string | null; approvedAt?: string | null; publishedAt?: string | null; schoolClass?: { name: string }; period?: { name: string; academicYear?: { name: string } }; studentName?: string; matricule?: string; marks?: { subject: string; assessment: string; score: number | null; status: string }[] };
type StudentRow = { id: string; matricule: string; fullName: string; class: string | null; academicYear: string | null };
type StudentSetup = { classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[] };
type SectionInfo = { id: string; name: string; educationLevel: "PRIMARY" | "SECONDARY"; subsystem: "ANGLOPHONE" | "FRANCOPHONE"; defaultDocumentLanguage: "en" | "fr"; configurationReviewed: boolean };
type BackfillReview = { id: string; targetType: string; targetId: string; createdAt: string };
type SectionState = { academicSetupReviewRequired: boolean; sections: SectionInfo[]; pendingBackfill: BackfillReview[] };
type SectionStructure = { classes: { id: string; name: string; level: string }[]; academicYears: { id: string; name: string; active: boolean }[]; subjects: { id: string; code: string; name: string }[]; offerings: { id: string; classId: string; subjectId: string; coefficient: number; maxMark: number }[]; periods: { id: string; name: string; kind: string; academicYearId: string; academicYear: { name: string } }[]; assessments: { id: string; name: string; periodId: string; offeringId: string; maxMark: number; weight: number }[] };
function LegacyAcademicSetupPanel({ role }: { role: string }) {
  const [state, setState] = useState<SectionState>({ academicSetupReviewRequired: true, sections: [], pendingBackfill: [] });
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [structure, setStructure] = useState<SectionStructure | null>(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState<"PRIMARY" | "SECONDARY">("SECONDARY");
  const [subsystem, setSubsystem] = useState<"ANGLOPHONE" | "FRANCOPHONE">("ANGLOPHONE");
  const [language, setLanguage] = useState<"en" | "fr">("en");
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [className, setClassName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [yearName, setYearName] = useState("");
  const [yearStart, setYearStart] = useState("");
  const [yearEnd, setYearEnd] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function load() {
    setError("");
    try { const response = await fetch("/api/school/v1/academic/sections", { cache: "no-store" }); const result = await response.json() as { data?: SectionState; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load academic sections."); setState(result.data); setSelectedSectionId((current) => current || result.data!.sections[0]?.id || ""); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load academic sections."); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!selectedSectionId) { setStructure(null); return; }
    let cancelled = false;
    void fetch(`/api/school/v1/academic/sections/${selectedSectionId}/structure`, { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: SectionStructure }; if (response.ok && result.data && !cancelled) setStructure(result.data); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [selectedSectionId, state.sections.length]);
  async function send(path: string, method: "POST" | "PATCH", body: unknown, key: string) {
    setBusy(key); setError("");
    try { const response = await fetch(`/api/school/v1/academic/sections${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const result = await response.json().catch(() => ({})) as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Academic setup could not be saved."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Academic setup could not be saved."); }
    finally { setBusy(""); }
  }
  const canManage = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  return <><div className="module-toolbar"><div><h1>Academic sections</h1><p>Manage independent primary and secondary curricula within this institution.</p></div><button type="button" className="module-secondary" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}
    {state.academicSetupReviewRequired && <section className="workspace-surface module-card"><h2>Legacy academic setup needs review</h2><p className="module-help">Existing classes, years, subjects, offerings, periods, enrollments, and assessments were left unassigned because their curriculum could not be safely inferred. Create the correct section, then assign linked records in the listed order.</p><span className="status-chip">{state.pendingBackfill.length} records need review</span></section>}
    {canManage && <section className="workspace-surface module-card"><h2>Create academic section</h2><form className="module-form" onSubmit={(event) => { event.preventDefault(); void send("", "POST", { name, educationLevel: level, subsystem, defaultDocumentLanguage: language }, "create").then(() => setName("")); }}><label>Section name<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Anglophone Primary" /></label><label>Education level<select value={level} onChange={(event) => setLevel(event.target.value as typeof level)}><option value="PRIMARY">Primary</option><option value="SECONDARY">Secondary</option></select></label><label>Curriculum<select value={subsystem} onChange={(event) => setSubsystem(event.target.value as typeof subsystem)}><option value="ANGLOPHONE">Anglophone</option><option value="FRANCOPHONE">Francophone</option></select></label><label>Document language<select value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}><option value="en">English</option><option value="fr">French</option></select></label><button className="module-primary" type="submit" disabled={busy === "create"}>{busy === "create" ? "Creating…" : "Create section"}</button></form></section>}
    <section className="workspace-surface module-card"><h2>Active sections</h2>{state.sections.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Section</th><th>Level</th><th>Curriculum</th><th>Reports</th><th>Configuration</th></tr></thead><tbody>{state.sections.map((section) => <tr key={section.id}><td><strong>{section.name}</strong></td><td>{section.educationLevel}</td><td>{section.subsystem}</td><td>{section.defaultDocumentLanguage.toUpperCase()}</td><td><span className={`status-chip ${section.configurationReviewed ? "pass" : ""}`}>{section.configurationReviewed ? "Reviewed" : "Needs review"}</span>{canManage && !section.configurationReviewed && state.pendingBackfill.length === 0 && <div className="result-actions"><input aria-label={`Review note for ${section.name}`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Pilot validation note" /><button className="module-secondary" type="button" disabled={busy === section.id || note.trim().length < 5} onClick={() => void send(`/${section.id}/review-configuration`, "POST", { note }, section.id)}>Mark reviewed</button></div>}</td></tr>)}</tbody></table></div> : <p className="module-empty">No academic sections have been created.</p>}</section>
    {canManage && state.pendingBackfill.length > 0 && <section className="workspace-surface module-card"><h2>Resolve legacy records</h2><p className="module-help">Map classes and years first. Then map offerings, periods, enrollments, and assessments only when their linked records match the chosen section.</p><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Record type</th><th>Record ID</th><th>Assign section</th><th /></tr></thead><tbody>{state.pendingBackfill.map((item) => <tr key={item.id}><td><strong>{item.targetType}</strong></td><td><code>{item.targetId}</code></td><td><select aria-label={`Section for ${item.targetType} ${item.targetId}`} value={selections[item.id] ?? ""} onChange={(event) => setSelections((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">Choose section</option>{state.sections.map((section) => <option key={section.id} value={section.id}>{section.name} · {section.educationLevel} · {section.subsystem}</option>)}</select></td><td><button className="module-secondary" type="button" disabled={busy === item.id || !selections[item.id]} onClick={() => void send(`/${selections[item.id]}/assign`, "PATCH", { targetType: item.targetType, targetId: item.targetId }, item.id)}>{busy === item.id ? "Saving…" : "Assign"}</button></td></tr>)}</tbody></table></div></section>}
  </>;
}

function StudentManagementPanel({ role }: { role: string }) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [setup, setSetup] = useState<StudentSetup>({ classes: [], academicYears: [] });
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [matricule, setMatricule] = useState("");
  const [classId, setClassId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/school/v1/mobile/students?page=1&pageSize=30", { cache: "no-store" });
      const result = await response.json() as { data?: StudentRow[]; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not load student records.");
      setStudents(result.data ?? []);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load student records."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void load();
    void fetch("/api/school/v1/results/options", { cache: "no-store" }).then(async (response) => {
      const result = await response.json() as { data?: StudentSetup };
      if (response.ok && result.data) { setSetup(result.data); setClassId(result.data.classes[0]?.id ?? ""); setAcademicYearId(result.data.academicYears.find((item) => item.active)?.id ?? result.data.academicYears[0]?.id ?? ""); }
    }).catch(() => undefined);
  }, []);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const sectionId = setup.classes.find((item) => item.id === classId)?.sectionId;
      if (!sectionId || setup.academicYears.find((item) => item.id === academicYearId)?.sectionId !== sectionId) throw new Error("Choose a class and academic year in the same reviewed section.");
      const response = await fetch("/api/school/v1/mobile/students", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ givenName, familyName, ...(matricule.trim() ? { matricule: matricule.trim() } : {}), classId, academicYearId, sectionId }) });
      const result = await response.json().catch(() => ({})) as { data?: { matricule: string }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not save the student record.");
      setGivenName(""); setFamilyName(""); setMatricule(""); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save the student record."); }
    finally { setBusy(false); }
  }
  const canCreate = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  return <><div className="module-toolbar"><div><h1>Students</h1><p>Records and current enrollments available to your account.</p></div><button className="module-secondary" type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}
    {canCreate && <section className="workspace-surface module-card"><h2>Add student</h2><p className="module-help">Leave matricule blank to generate a stable school-unique identifier automatically.</p><form className="module-form" onSubmit={create}><label>Given name<input required maxLength={100} value={givenName} onChange={(event) => setGivenName(event.target.value)} /></label><label>Family name<input required maxLength={100} value={familyName} onChange={(event) => setFamilyName(event.target.value)} /></label><label>Matricule<input maxLength={50} value={matricule} onChange={(event) => setMatricule(event.target.value)} placeholder="Auto-generate" /></label><label>Class<select required value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">Select class</option>{setup.classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select></label><label>Academic year<select required value={academicYearId} onChange={(event) => setAcademicYearId(event.target.value)}><option value="">Select year</option>{setup.academicYears.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? " · Active" : ""}</option>)}</select></label><button className="module-primary" type="submit" disabled={busy}>{busy && <span className="loading-spinner" aria-hidden="true" />}{busy ? "Saving…" : "Save student"}</button></form></section>}
    <section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>Student records</h2><p>Showing the first 30 authorized records.</p></div></div>{loading ? <div className="loading-skeleton-table" role="status" aria-label="Loading student records" aria-busy="true">{[1, 2, 3, 4].map((item) => <div className="loading-skeleton loading-skeleton-row" key={item} />)}</div> : <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Learner</th><th>Matricule</th><th>Class</th><th>Academic year</th></tr></thead><tbody>{students.map((student) => <tr key={student.id}><td><strong>{student.fullName}</strong></td><td>{student.matricule}</td><td>{student.class ?? "—"}</td><td>{student.academicYear ?? "—"}</td></tr>)}</tbody></table>{students.length === 0 && <p className="module-empty">No student records are available.</p>}</div>}</section>
  </>;
}

type StaffRow = { id: string; fullName: string; email: string; role: "TEACHER" | "EXAM_OFFICER" | "BURSAR"; status: "ACTIVE" | "INACTIVE" };
function StaffManagementPanel({ role }: { role: string }) {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRow["role"]>("TEACHER");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const canManage = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  async function load() {
    try {
      const response = await fetch("/api/school/v1/mobile/staff", { cache: "no-store" });
      const result = await response.json() as { data?: StaffRow[]; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not load staff directory.");
      setStaff(result.data ?? []);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load staff directory."); }
  }
  useEffect(() => { void load(); }, []);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("create"); setError(""); setTemporaryPassword("");
    try {
      const response = await fetch("/api/school/v1/mobile/staff/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fullName, email, role: staffRole }) });
      const result = await response.json() as { data?: StaffRow; temporaryPassword?: string; message?: string };
      if (!response.ok || !result.data || !result.temporaryPassword) throw new Error(result.message ?? "Could not create staff account.");
      setTemporaryPassword(result.temporaryPassword); setFullName(""); setEmail(""); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create staff account."); }
    finally { setBusy(""); }
  }
  async function setStatus(member: StaffRow, status: StaffRow["status"]) {
    setBusy(member.id); setError("");
    try {
      const response = await fetch(`/api/school/v1/mobile/staff/${member.id}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not update staff access.");
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not update staff access."); }
    finally { setBusy(""); }
  }
  return <><div className="module-toolbar"><div><h1>Staff</h1><p>Manage school staff accounts and their access to the workspace.</p></div><button className="module-secondary" type="button" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}{canManage && <section className="workspace-surface module-card"><h2>Create staff account</h2><p className="module-help">A temporary password is shown once. Give it to the staff member securely; they must replace it after sign-in.</p><form className="module-form" onSubmit={create}><label>Full name<input required minLength={2} maxLength={160} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label><label>Email<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Role<select value={staffRole} onChange={(event) => setStaffRole(event.target.value as StaffRow["role"])}><option value="TEACHER">Teacher</option><option value="EXAM_OFFICER">Examination officer</option><option value="BURSAR">Bursar</option></select></label><button className="module-primary" disabled={busy === "create"}>{busy === "create" ? "Creating…" : "Create staff account"}</button></form>{temporaryPassword && <p className="status-chip pass">Temporary password (copy now): <code>{temporaryPassword}</code></p>}</section>}<section className="workspace-surface module-card"><h2>Staff directory</h2><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th>{canManage && <th>Access</th>}</tr></thead><tbody>{staff.map((member) => <tr key={member.id}><td><strong>{member.fullName}</strong></td><td>{member.email}</td><td>{member.role.replaceAll("_", " ")}</td><td>{member.status}</td>{canManage && <td><button className="module-secondary" disabled={busy === member.id} onClick={() => void setStatus(member, member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")}>{member.status === "ACTIVE" ? "Deactivate" : "Activate"}</button></td>}</tr>)}</tbody></table>{staff.length === 0 && <p className="module-empty">No staff records are available.</p>}</div></section></>;
}

type MarkAssessment = { id: string; name: string; maxMark: number; periodName: string; marksEntered: number };
type MarkOffering = { id: string; className: string; subjectName: string; assessments: MarkAssessment[] };
type MarkLearner = { enrollmentId: string; fullName: string; matricule: string; score: number | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; version: number };
function MarkOperationsPanel({ role }: { role: string }) {
  const [offerings, setOfferings] = useState<MarkOffering[]>([]);
  const [selected, setSelected] = useState<MarkAssessment | null>(null);
  const [learners, setLearners] = useState<MarkLearner[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  async function loadAssignments() {
    try {
      const response = await fetch("/api/school/v1/mobile/assignments?page=1&pageSize=30", { cache: "no-store" });
      const result = await response.json() as { data?: { id: string; className: string; subjectName: string; assessments: MarkAssessment[] }[]; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not load assessment assignments.");
      setOfferings(result.data ?? []);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load assessment assignments."); }
  }
  useEffect(() => { void loadAssignments(); }, []);
  async function loadRoster(assessment: MarkAssessment) {
    setSelected(assessment); setError(""); setLearners([]);
    try {
      const response = await fetch(`/api/school/v1/mobile/assessments/${assessment.id}/roster`, { cache: "no-store" });
      const result = await response.json() as { data?: { students: MarkLearner[] }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load learner roster.");
      setLearners(result.data.students); setDrafts(Object.fromEntries(result.data.students.map((item) => [item.enrollmentId, item.score === null ? "" : String(item.score)])));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load learner roster."); }
  }
  async function saveMark(learner: MarkLearner) {
    if (!selected) return;
    const rawScore = drafts[learner.enrollmentId]?.trim() ?? "";
    const score = rawScore ? Number(rawScore) : null;
    if (rawScore && (!Number.isFinite(score) || score! < 0 || score! > selected.maxMark)) { setError(`Enter a score from 0 to ${selected.maxMark}.`); return; }
    const status = score === null ? learner.status === "SCORED" ? "MISSING" : learner.status : "SCORED";
    setBusy(learner.enrollmentId); setError("");
    try {
      const response = await fetch("/api/school/v1/mobile/marks", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ assessmentId: selected.id, enrollmentId: learner.enrollmentId, score: status === "SCORED" ? score : null, status, expectedVersion: learner.version }) });
      const result = await response.json() as { data?: { score: number | null; status: MarkLearner["status"]; version: number }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Mark could not be saved. Reload the roster before retrying.");
      setLearners((items) => items.map((item) => item.enrollmentId === learner.enrollmentId ? { ...item, ...result.data! } : item));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Mark could not be saved."); }
    finally { setBusy(""); }
  }
  const canEdit = ["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(role);
  return <><div className="module-toolbar"><div><h1>Marks entry</h1><p>Enter marks for assigned assessments. Saves are online and version checked.</p></div><button type="button" className="module-secondary" onClick={() => void loadAssignments()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}{!selected ? <section className="workspace-surface module-card"><h2>Assessments</h2>{offerings.map((offering) => <article key={offering.id} className="module-card"><h3>{offering.className} · {offering.subjectName}</h3>{offering.assessments.map((assessment) => <button type="button" className="module-secondary" key={assessment.id} onClick={() => void loadRoster(assessment)}>{assessment.name} · {assessment.periodName} · out of {assessment.maxMark} · {assessment.marksEntered} marks</button>)}</article>)}{offerings.length === 0 && <p className="module-empty">No assessments are assigned to this account.</p>}</section> : <section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>{selected.name}</h2><p>Maximum score {selected.maxMark}. {role === "TEACHER" ? "Only your current assignments are available." : "Authorized school assessment roster."}</p></div><button className="module-secondary" onClick={() => setSelected(null)}>Back to assessments</button></div><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Learner</th><th>Matricule</th><th>Score</th><th>Status</th><th /></tr></thead><tbody>{learners.map((learner) => <tr key={learner.enrollmentId}><td>{learner.fullName}</td><td>{learner.matricule}</td><td><input aria-label={`Score for ${learner.fullName}`} type="number" min="0" max={selected.maxMark} step="0.01" disabled={!canEdit} value={drafts[learner.enrollmentId] ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [learner.enrollmentId]: event.target.value }))} /></td><td>{learner.status}</td><td>{canEdit && <button className="module-secondary" disabled={busy === learner.enrollmentId} onClick={() => void saveMark(learner)}>{busy === learner.enrollmentId ? "Saving…" : "Save"}</button>}</td></tr>)}</tbody></table>{learners.length === 0 && <p className="module-empty">No active learners are enrolled for this assessment.</p>}</div></section>}</>;
}

type TenantProfile = { id: string; code: string; slug: string; name: string; town: string; region: string; division: string; status: string; verifiedAt: string | null };
function SchoolProfilePanel({ role }: { role: string }) {
  const [profile, setProfile] = useState<TenantProfile | null>(null);
  const [form, setForm] = useState({ name: "", town: "", region: "", division: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canEdit = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  async function load() {
    try { const response = await fetch("/api/school/v1/school-workspace/profile", { cache: "no-store" }); const result = await response.json() as { data?: TenantProfile; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load institution profile."); setProfile(result.data); setForm({ name: result.data.name, town: result.data.town, region: result.data.region, division: result.data.division }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load institution profile."); }
  }
  useEffect(() => { void load(); }, []);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try { const response = await fetch("/api/school/v1/school-workspace/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(form) }); const result = await response.json() as { data?: TenantProfile; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not save institution profile."); setProfile(result.data); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save institution profile."); }
    finally { setBusy(false); }
  }
  return <><div className="module-toolbar"><div><h1>School profile</h1><p>Institution details come from the school record.</p></div><button className="module-secondary" type="button" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}{profile && <><section className="workspace-surface module-card"><div className="result-summary"><span><strong>{profile.status}</strong><small>Institution status</small></span><span><strong>{profile.code}</strong><small>Institution code</small></span><span><strong>{profile.verifiedAt ? new Date(profile.verifiedAt).toLocaleDateString() : "Pending"}</strong><small>Verification</small></span></div></section><section className="workspace-surface module-card"><h2>Institution details</h2><form className="profile-form" onSubmit={save}><label>Institution name<input disabled={!canEdit} required minLength={2} maxLength={180} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>Institution code<input value={profile.code} disabled /></label><label>Institution slug<input value={profile.slug} disabled /></label><label>Town<input disabled={!canEdit} required value={form.town} onChange={(event) => setForm({ ...form, town: event.target.value })} /></label><label>Region<input disabled={!canEdit} required value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} /></label><label>Division<input disabled={!canEdit} required value={form.division} onChange={(event) => setForm({ ...form, division: event.target.value })} /></label>{canEdit && <button className="module-primary" disabled={busy}>{busy ? "Saving…" : "Save institution details"}</button>}</form></section></>}</>;
}

type AuditRow = { id: string; action: string; targetType: string; targetId: string | null; actorId: string | null; reason: string | null; createdAt: string; metadata: unknown };
function AuditPanel({ role }: { role: string }) {
  const [events, setEvents] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState("");
  async function load(nextPage = page) {
    try { const response = await fetch(`/api/school/v1/school-workspace/audit?page=${nextPage}`, { cache: "no-store" }); const result = await response.json() as { data?: AuditRow[]; pagination?: { totalPages: number }; message?: string }; if (!response.ok || !result.data || !result.pagination) throw new Error(result.message ?? "Could not load audit history."); setEvents(result.data); setPage(nextPage); setTotalPages(Math.max(1, result.pagination.totalPages)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load audit history."); }
  }
  useEffect(() => { void load(1); }, []);
  if (!["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(role)) return <p className="workspace-error">Audit history is not available to this role.</p>;
  return <><div className="module-toolbar"><div><h1>Audit log</h1><p>Tenant scoped record of school workspace changes.</p></div><button type="button" className="module-secondary" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}<section className="workspace-surface module-card"><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Action</th><th>Target</th><th>Actor</th><th>Reason</th><th>Time</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td><strong>{event.action}</strong></td><td>{event.targetType}{event.targetId ? ` · ${event.targetId}` : ""}</td><td>{event.actorId ?? "System"}</td><td>{event.reason ?? "—"}</td><td>{new Date(event.createdAt).toLocaleString()}</td></tr>)}</tbody></table>{events.length === 0 && <p className="module-empty">No audit events recorded yet.</p>}</div><div className="pagination"><button disabled={page <= 1} onClick={() => void load(page - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button disabled={page >= totalPages} onClick={() => void load(page + 1)}>Next</button></div></section></>;
}

type FeePaymentRow = { id: string; amount: number; method: string; reference: string | null; status: "POSTED" | "REVERSED"; reversalReason: string | null; createdAt: string };
type FeeAccountRow = { id: string; studentId: string; academicYearId: string; academicYear: string; studentName: string; matricule: string; className: string | null; amountDue: number; amountPaid: number; balance: number; currency: string; payments: FeePaymentRow[] };
function SchoolFeesPanel({ role }: { role: string }) {
  const [accounts, setAccounts] = useState<FeeAccountRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [years, setYears] = useState<{ id: string; name: string; active: boolean }[]>([]);
  const [studentId, setStudentId] = useState("");
  const [yearId, setYearId] = useState("");
  const [amountDue, setAmountDue] = useState("");
  const [paymentAmount, setPaymentAmount] = useState<Record<string, string>>({});
  const [paymentMethod, setPaymentMethod] = useState<Record<string, string>>({});
  const [references, setReferences] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canManageAccounts = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  async function load() {
    setError("");
    try {
      const response = await fetch(`/api/school/v1/school-workspace/fees?query=${encodeURIComponent(query)}`, { cache: "no-store" });
      const result = await response.json() as { data?: FeeAccountRow[]; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load fee accounts.");
      setAccounts(result.data);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load fee accounts."); }
  }
  useEffect(() => { void load(); }, [query]);
  useEffect(() => {
    if (!canManageAccounts) return;
    void Promise.all([fetch("/api/school/v1/mobile/students?page=1&pageSize=30", { cache: "no-store" }).then((response) => response.json()), fetch("/api/school/v1/results/options", { cache: "no-store" }).then((response) => response.json())]).then(([studentResult, optionsResult]) => {
      const studentData = studentResult as { data?: StudentRow[] };
      const options = optionsResult as { data?: { academicYears: { id: string; name: string; active: boolean }[] } };
      setStudents(studentData.data ?? []); const nextYears = options.data?.academicYears ?? []; setYears(nextYears); setStudentId(studentData.data?.[0]?.id ?? ""); setYearId(nextYears.find((item) => item.active)?.id ?? nextYears[0]?.id ?? "");
    }).catch(() => undefined);
  }, [canManageAccounts]);
  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("account"); setError(""); setNotice("");
    try { const response = await fetch("/api/school/v1/school-workspace/fees/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ studentId, academicYearId: yearId, amountDue: Number(amountDue) }) }); const result = await response.json() as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Fee account could not be saved."); setNotice("Fee account saved."); setAmountDue(""); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Fee account could not be saved."); }
    finally { setBusy(""); }
  }
  async function record(account: FeeAccountRow) {
    setBusy(account.id); setError(""); setNotice("");
    try { const reference = references[account.id]?.trim(); const response = await fetch(`/api/school/v1/school-workspace/fees/accounts/${account.id}/payments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ amount: Number(paymentAmount[account.id]), method: paymentMethod[account.id] ?? "CASH", ...(reference ? { reference } : {}) }) }); const result = await response.json() as { data?: { receiptNumber: string }; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Payment could not be recorded."); setNotice(`Payment recorded · receipt ${result.data.receiptNumber}`); setPaymentAmount((current) => ({ ...current, [account.id]: "" })); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Payment could not be recorded."); }
    finally { setBusy(""); }
  }
  async function reverse(payment: FeePaymentRow) {
    setBusy(payment.id); setError("");
    try { const response = await fetch(`/api/school/v1/school-workspace/fees/payments/${payment.id}/reverse`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: reasons[payment.id] ?? "" }) }); const result = await response.json() as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Payment could not be reversed."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Payment could not be reversed."); }
    finally { setBusy(""); }
  }
  const collected = accounts.reduce((sum, item) => sum + item.amountPaid, 0);
  const due = accounts.reduce((sum, item) => sum + item.amountDue, 0);
  const outstanding = accounts.reduce((sum, item) => sum + item.balance, 0);
  return <><div className="module-toolbar"><div><h1>School fees</h1><p>Record payments received outside this app. No payment processing is performed here.</p></div><button type="button" className="module-secondary" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}{notice && <p className="module-notice" role="status">{notice}</p>}<section className="workspace-surface module-card"><div className="result-summary"><span><strong>{due.toLocaleString()} XAF</strong><small>Account charges</small></span><span><strong>{collected.toLocaleString()} XAF</strong><small>Recorded payments</small></span><span><strong>{outstanding.toLocaleString()} XAF</strong><small>Outstanding balance</small></span></div></section>{canManageAccounts && <section className="workspace-surface module-card"><h2>Set learner fee account</h2><form className="module-form" onSubmit={createAccount}><label>Learner<select required value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Select learner</option>{students.map((student) => <option key={student.id} value={student.id}>{student.fullName} · {student.matricule}</option>)}</select></label><label>Academic year<select required value={yearId} onChange={(event) => setYearId(event.target.value)}><option value="">Select year</option>{years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.active ? " · Active" : ""}</option>)}</select></label><label>Amount due (XAF)<input required type="number" min="0.01" step="0.01" value={amountDue} onChange={(event) => setAmountDue(event.target.value)} /></label><button className="module-primary" disabled={busy === "account" || !studentId || !yearId}>{busy === "account" ? "Saving…" : "Save fee account"}</button></form></section>}<section className="workspace-surface module-card"><div className="module-list-heading"><h2>Fee accounts</h2><label className="table-search"><Search size={15} /><input aria-label="Search fee accounts" placeholder="Search learner" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>{accounts.map((account) => <article className="module-card" key={account.id}><div className="module-list-heading"><div><h3>{account.studentName} · {account.matricule}</h3><p>{account.className ?? "No active class"} · {account.academicYear}</p></div><span className="status-chip">Balance {account.balance.toLocaleString()} {account.currency}</span></div><p className="module-help">Due {account.amountDue.toLocaleString()} · Paid {account.amountPaid.toLocaleString()} {account.currency}</p>{role !== "PRINCIPAL" && account.balance > 0 && <div className="result-actions"><label>Amount<input type="number" min="0.01" max={account.balance} step="0.01" value={paymentAmount[account.id] ?? ""} onChange={(event) => setPaymentAmount((current) => ({ ...current, [account.id]: event.target.value }))} /></label><label>Method<select value={paymentMethod[account.id] ?? "CASH"} onChange={(event) => setPaymentMethod((current) => ({ ...current, [account.id]: event.target.value }))}><option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank transfer</option><option value="MOBILE_MONEY">Mobile money</option><option value="CHEQUE">Cheque</option><option value="OTHER">Other</option></select></label><label>Reference<input value={references[account.id] ?? ""} onChange={(event) => setReferences((current) => ({ ...current, [account.id]: event.target.value }))} /></label><button className="module-primary" disabled={Boolean(busy) || Number(paymentAmount[account.id]) <= 0} onClick={() => void record(account)}>{busy === account.id ? "Saving…" : "Record payment"}</button></div>}{account.payments.map((payment) => <div className="module-record" key={payment.id}><span><strong>{payment.amount.toLocaleString()} {account.currency} · {payment.method}</strong><small>{payment.reference ?? "No reference"} · {dateLabel(payment.createdAt)} · {payment.status}</small>{payment.reversalReason && <small>Reversal: {payment.reversalReason}</small>}</span>{canManageAccounts && payment.status === "POSTED" && <span className="record-actions"><input aria-label={`Reason to reverse payment ${payment.id}`} value={reasons[payment.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [payment.id]: event.target.value }))} placeholder="Reversal reason" /><button className="row-action danger" disabled={Boolean(busy) || (reasons[payment.id] ?? "").trim().length < 5} onClick={() => void reverse(payment)}>Reverse</button></span>}</div>)}</article>)}{accounts.length === 0 && <p className="module-empty">No fee accounts are configured for these learners.</p>}</section></>;
}

type SchoolRequestRow = { id: string; title: string; description: string | null; status: "OPEN" | "IN_REVIEW" | "RESOLVED"; createdAt: string; updatedAt: string };
function SchoolRequestsPanel({ role }: { role: string }) {
  const [requests, setRequests] = useState<SchoolRequestRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const canManage = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  async function load() {
    try { const response = await fetch("/api/school/v1/school-workspace/requests", { cache: "no-store" }); const result = await response.json() as { data?: SchoolRequestRow[]; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load school requests."); setRequests(result.data); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load school requests."); }
  }
  useEffect(() => { if (canManage) void load(); }, [canManage]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("create"); setError("");
    try { const response = await fetch("/api/school/v1/school-workspace/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, ...(description.trim() ? { description: description.trim() } : {}) }) }); const result = await response.json() as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Could not create request."); setTitle(""); setDescription(""); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not create request."); }
    finally { setBusy(""); }
  }
  async function updateStatus(item: SchoolRequestRow, status: SchoolRequestRow["status"]) {
    setBusy(item.id); setError("");
    try { const response = await fetch(`/api/school/v1/school-workspace/requests/${item.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) }); const result = await response.json() as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Could not update request."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not update request."); }
    finally { setBusy(""); }
  }
  if (!canManage) return <p className="workspace-error">Requests are not available to this role.</p>;
  return <><div className="module-toolbar"><div><h1>Requests</h1><p>Track institution operations and follow-up items.</p></div><button className="module-secondary" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}<section className="workspace-surface module-card"><h2>Create request</h2><form className="module-form request-form" onSubmit={create}><label>Request title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} minLength={4} required /></label><label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} /></label><button className="module-primary" disabled={busy === "create"}>{busy === "create" ? "Saving…" : "Create request"}</button></form></section><section className="workspace-surface module-card"><h2>Requests <span className="count-pill">{requests.length}</span></h2><div className="module-records">{requests.map((item) => <article className="module-record" key={item.id}><span><strong>{item.title}</strong><small>{item.description || "No description"}</small><small>Created {dateLabel(item.createdAt)} · Updated {dateLabel(item.updatedAt)}</small></span><span className="record-actions"><span className={`status-chip ${item.status === "RESOLVED" ? "pass" : ""}`}>{item.status.replaceAll("_", " ")}</span><select aria-label={`Status for ${item.title}`} value={item.status} disabled={busy === item.id} onChange={(event) => void updateStatus(item, event.target.value as SchoolRequestRow["status"])}><option value="OPEN">Open</option><option value="IN_REVIEW">In review</option><option value="RESOLVED">Resolved</option></select></span></article>)}</div>{requests.length === 0 && <p className="module-empty">No requests have been created.</p>}</section></>;
}

type SchoolDocumentRow = { id: string; originalName: string | null; mimeType: string; bytes: string; createdAt: string };
function SchoolDocumentsPanel({ role }: { role: string }) {
  const [documents, setDocuments] = useState<SchoolDocumentRow[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const canManage = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  async function load() {
    try { const response = await fetch("/api/school/v1/school-workspace/documents", { cache: "no-store" }); const result = await response.json() as { data?: SchoolDocumentRow[]; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load school documents."); setDocuments(result.data); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load school documents."); }
  }
  useEffect(() => { void load(); }, []);
  async function upload(file: File) {
    setBusy("upload"); setError("");
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("School documents must be 5 MB or smaller.");
      const bytes = new Uint8Array(await file.arrayBuffer()); let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 8192, bytes.length)));
      const contentBase64 = btoa(binary);
      const response = await fetch("/api/school/v1/school-workspace/documents", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fileName: file.name, mimeType: file.type, contentBase64 }) });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Document could not be uploaded. Check that private storage is configured.");
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Document could not be uploaded."); }
    finally { setBusy(""); }
  }
  async function download(document: SchoolDocumentRow) {
    setBusy(document.id); setError("");
    try { const response = await fetch(`/api/school/v1/school-workspace/documents/${document.id}/download`, { method: "POST" }); const result = await response.json() as { data?: { url: string }; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not create a download link."); window.location.assign(result.data.url); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not download document."); }
    finally { setBusy(""); }
  }
  async function remove(document: SchoolDocumentRow) {
    if (!window.confirm(`Delete ${document.originalName ?? "this document"}?`)) return;
    setBusy(document.id); setError("");
    try { const response = await fetch(`/api/school/v1/school-workspace/documents/${document.id}/delete`, { method: "POST" }); const result = await response.json() as { message?: string }; if (!response.ok) throw new Error(result.message ?? "Could not delete document."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Could not delete document."); }
    finally { setBusy(""); }
  }
  return <><div className="module-toolbar"><div><h1>School documents</h1><p>Private files are stored for this institution and downloads use expiring links.</p></div><button className="module-secondary" onClick={() => void load()}>Refresh</button></div>{error && <p className="workspace-error" role="alert">{error}</p>}{canManage && <section className="workspace-surface module-card"><h2>Upload document</h2><p className="module-help">PDF, CSV, or Excel workbook · up to 5 MB.</p><label className="upload-drop"><FileText size={22} /><strong>{busy === "upload" ? "Uploading…" : "Choose a school document"}</strong><small>Files are uploaded to private school storage.</small><input type="file" accept="application/pdf,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy === "upload"} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.currentTarget.value = ""; }} /></label></section>}<section className="workspace-surface module-card"><h2>Stored documents</h2><div className="module-records">{documents.map((document) => <div className="module-record" key={document.id}><span><strong>{document.originalName ?? "School document"}</strong><small>{(Number(document.bytes) / 1024).toFixed(0)} KB · {document.mimeType} · {dateLabel(document.createdAt)}</small></span><span className="record-actions"><button className="row-action" disabled={busy === document.id} onClick={() => void download(document)} aria-label={`Download ${document.originalName ?? "document"}`}><FileText size={15} /></button>{canManage && <button className="row-action danger" disabled={busy === document.id} onClick={() => void remove(document)} aria-label={`Delete ${document.originalName ?? "document"}`}><Trash2 size={15} /></button>}</span></div>)}</div>{documents.length === 0 && <p className="module-empty">No documents are stored for this institution.</p>}</section></>;
}

function ResultWorkflowPanel({ role }: { role: string }) {
  const [runs, setRuns] = useState<ResultRunRow[]>([]);
  const [options, setOptions] = useState<{ classes: { id: string; name: string; level: string }[]; periods: { id: string; name: string; academicYear: { name: string } }[] }>({ classes: [], periods: [] });
  const [classId, setClassId] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/school/v1/mobile/results?page=1&pageSize=30", { cache: "no-store" });
      const result = await response.json() as { data?: ResultRunRow[]; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not load school results.");
      setRuns(result.data ?? []);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load school results."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void load();
    void fetch("/api/school/v1/results/options", { cache: "no-store" }).then(async (response) => {
      const result = await response.json() as { data?: typeof options; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load result setup choices.");
      setOptions(result.data); setClassId((value) => value || result.data!.classes[0]?.id || ""); setPeriodId((value) => value || result.data!.periods.find((item) => item.academicYear)?.id || "");
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load result setup choices."));
  }, []);
  async function act(runId: string, action: string) {
    if (["reopen", "return"].includes(action) && reason.trim().length < 5) { setError("Add a reason of at least five characters."); return; }
    setBusy(`${runId}:${action}`); setError("");
    try {
      const response = await fetch(`/api/school/v1/results/${runId}/${action}`, { method: "POST", headers: { "content-type": "application/json" }, ...(["reopen", "return"].includes(action) ? { body: JSON.stringify({ reason: reason.trim() }) } : {}) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "The result action could not be completed.");
      setReason(""); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The result action could not be completed."); }
    finally { setBusy(""); }
  }
  async function createRun() {
    if (!classId || !periodId) { setError("Choose a class and academic period."); return; }
    setBusy("create"); setError("");
    try {
      const response = await fetch("/api/school/v1/results/runs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ classId, periodId }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not start the result run.");
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not start the result run."); }
    finally { setBusy(""); }
  }
  const canFinalize = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  return <><div className="module-toolbar"><div><h1>Results</h1><p>Review result status and complete only the actions allowed for your school role.</p></div><button type="button" className="module-secondary" onClick={() => void load()} disabled={loading}>Refresh</button></div>
    {(["SCHOOL_ADMIN", "PRINCIPAL", "EXAM_OFFICER"].includes(role)) && <section className="workspace-surface module-card result-create"><h2>Start a result run</h2><p className="module-help">Choose a class and period with configured assessments. Existing runs open at their current status.</p><div className="result-actions"><label>Class<select value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">Select class</option>{options.classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select></label><label>Period<select value={periodId} onChange={(event) => setPeriodId(event.target.value)}><option value="">Select period</option>{options.periods.map((item) => <option key={item.id} value={item.id}>{item.academicYear.name} · {item.name}</option>)}</select></label><button type="button" className="module-primary" disabled={busy === "create" || !options.classes.length || !options.periods.length} onClick={() => void createRun()}>{busy === "create" ? "Opening…" : "Open result run"}</button></div></section>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {loading ? <section className="workspace-surface module-card" aria-label="Loading result runs" aria-busy="true"><div className="loading-status" role="status"><span className="loading-spinner" aria-hidden="true" /> Loading authorized result runs</div><div className="loading-skeleton-table" aria-hidden="true">{[1, 2, 3].map((item) => <div className="loading-skeleton loading-skeleton-row" key={item} />)}</div></section> : runs.length === 0 ? <section className="workspace-surface module-card"><h2>No result runs</h2><p className="module-empty">There are no result runs available to this role yet. Result runs are created from the school’s academic setup.</p></section> : runs.map((run) => <section className="workspace-surface module-card" key={run.id}><div className="module-list-heading"><div><h2>{run.studentName ? `${run.studentName} · ${run.schoolClass?.name ?? "Class"}` : run.schoolClass?.name ?? "Class result"}</h2><p>{[run.period?.name, run.period?.academicYear?.name, run.matricule].filter(Boolean).join(" · ")}</p></div><span className={`status-chip ${run.status === "PUBLISHED" ? "pass" : ""}`}>{run.status}</span></div>
      {run.marks?.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Subject</th><th>Assessment</th><th>Result</th></tr></thead><tbody>{run.marks.map((mark, index) => <tr key={`${mark.subject}-${mark.assessment}-${index}`}><td>{mark.subject}</td><td>{mark.assessment}</td><td>{mark.score === null ? mark.status : mark.score}</td></tr>)}</tbody></table></div> : <p className="module-help">Run version {run.version ?? "—"}{run.submittedAt ? ` · submitted ${dateLabel(run.submittedAt)}` : ""}{run.approvedAt ? ` · approved ${dateLabel(run.approvedAt)}` : ""}{run.publishedAt ? ` · published ${dateLabel(run.publishedAt)}` : ""}</p>}
      <div className="result-actions">{["SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"].includes(role) && ["DRAFT", "RETURNED", "REOPENED"].includes(run.status) && <button className="module-primary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "submit")}>{busy === `${run.id}:submit` ? "Submitting…" : "Submit for review"}</button>}{role === "EXAM_OFFICER" && run.status === "SUBMITTED" && <button className="module-secondary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "review")}>{busy === `${run.id}:review` ? "Reviewing…" : "Recommend approval"}</button>}{canFinalize && ["SUBMITTED", "REVIEWED"].includes(run.status) && <button className="module-primary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "approve")}>{busy === `${run.id}:approve` ? "Approving…" : "Approve and lock"}</button>}{canFinalize && run.status === "APPROVED" && <button className="module-primary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "publish")}>{busy === `${run.id}:publish` ? "Publishing…" : "Publish results"}</button>}{((canFinalize && ["APPROVED", "PUBLISHED"].includes(run.status)) || (role === "EXAM_OFFICER" && ["SUBMITTED", "REVIEWED"].includes(run.status))) && <><label className="payment-entry">{canFinalize ? "Reopen reason" : "Correction reason"}<input value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} /></label>{canFinalize ? <button className="module-secondary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "reopen")}>{busy === `${run.id}:reopen` ? "Reopening…" : "Reopen with reason"}</button> : <button className="module-secondary" type="button" disabled={Boolean(busy)} onClick={() => void act(run.id, "return")}>{busy === `${run.id}:return` ? "Returning…" : "Return for correction"}</button>}</>}</div>
    </section>)}</>;
}

function ConfirmationDialog({ confirmation, onCancel, onConfirm }: { confirmation: Confirmation; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const confirmButton = document.getElementById("confirmation-action");
    confirmButton?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") { onCancel(); return; }
      if (event.key !== "Tab") return;
      const dialog = document.getElementById("confirmation-dialog");
      const focusable = dialog?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0]!; const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", handleKey);
    return () => { document.removeEventListener("keydown", handleKey); previousFocus?.focus(); };
  }, [onCancel]);
  return <div className="confirmation-backdrop"><section id="confirmation-dialog" className="confirmation-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirmation-title" aria-describedby="confirmation-description"><span className="confirmation-icon" aria-hidden="true"><Trash2 size={19} /></span><h2 id="confirmation-title">{confirmation.title}</h2><p id="confirmation-description">{confirmation.description}</p><div className="confirmation-actions"><button type="button" className="confirmation-cancel" onClick={onCancel}>Cancel</button><button id="confirmation-action" type="button" className="confirmation-danger" onClick={onConfirm}>{confirmation.actionLabel}</button></div></section></div>;
}

function Overview({ data, session, school, setView, loading, role }: { data: WorkspaceData; session: Session | null; school: Institution; setView: (view: string) => void; loading: boolean; role: string }) {
  const [cards, setCards] = useState<{ key: string; label: string; value: number | null; note: string }[]>([]);
  const [children, setChildren] = useState<{ id: string; fullName: string; matricule: string; class: string | null; academicYear: string | null }[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/school/v1/mobile/overview", { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: { cards: typeof cards }; message?: string }; if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load workspace overview."); if (!cancelled) setCards(result.data.cards); }).catch((caught) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load workspace overview."); });
    if (role === "PARENT") void fetch("/api/school/v1/mobile/children", { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: typeof children }; if (response.ok && result.data && !cancelled) setChildren(result.data); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [role]);
  const isParent = role === "PARENT";
  return <><div className="workspace-heading"><div><h1>{isParent ? "Family overview" : role === "TEACHER" ? "Teaching overview" : role === "BURSAR" ? "Finance overview" : "School overview"}</h1><p>{school.name}{school.town ? ` · ${school.town} / ${school.region}` : ""}</p></div><span className="workspace-code">{school.code}</span></div><section className="welcome-banner"><div><h2>Welcome back{session?.data ? `, ${session.data.fullName.split(" ")[0]}` : ""}</h2><p>{isParent ? "View linked children and published school results." : "Your school workspace at a glance."}</p></div><div className="welcome-decoration" aria-hidden="true"><BookOpenCheck size={38} strokeWidth={1.3} /></div></section>{error && <p className="workspace-error" role="alert">{error}</p>}<section className="overview-stats" aria-label="Workspace summary">{loading && !cards.length ? <div className="loading-skeleton-grid" role="status" aria-label="Loading workspace summary" aria-busy="true">{[1, 2, 3, 4].map((item) => <div className="loading-skeleton loading-skeleton-card" key={item}><div className="loading-skeleton loading-skeleton-line"/><div className="loading-skeleton loading-skeleton-line"/></div>)}</div> : cards.map((card) => <Stat key={card.key} icon={card.key.toLowerCase().includes("student") || card.key.toLowerCase().includes("child") ? <UsersRound size={17} /> : card.key.toLowerCase().includes("class") || card.key.toLowerCase().includes("assignment") ? <BookOpenCheck size={17} /> : <ClipboardCheck size={17} />} label={card.label} value={card.value ?? "—"} detail={card.note} />)}</section>{isParent && <section className="workspace-surface module-card"><h2>Children linked to your account</h2>{children.length ? children.map((child) => <div className="account-card" key={child.id}><span className="profile-avatar">{child.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><span><strong>{child.fullName}</strong><small>{child.matricule} · {child.class ?? "No active class"} · {child.academicYear ?? "No active year"}</small></span><button className="module-primary" onClick={() => setView("Results")}>View reports <ChevronRight size={16} /></button></div>) : <p className="module-empty">No learners are linked to this family account.</p>}</section>}<section className="workspace-surface module-card"><h2>Quick actions</h2><div className="result-actions">{role === "TEACHER" && <button className="module-primary" onClick={() => setView("Marks entry")}>Continue marks entry</button>}{["SCHOOL_ADMIN", "PRINCIPAL"].includes(role) && <><button className="module-secondary" onClick={() => setView("Students")}>Students</button><button className="module-secondary" onClick={() => setView("Academic setup")}>Academic setup</button><button className="module-secondary" onClick={() => setView("Results")}>Results</button></>}{role === "BURSAR" && <button className="module-primary" onClick={() => setView("School fees")}>Open fee accounts</button>}</div></section></>;
}
function Stat({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: React.ReactNode; detail: string }) { return <article className="overview-stat"><div className="stat-heading"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong>{value}</strong><small>{detail}</small></article>; }

function WorkspaceSection({ view, data, setData, update, log, session, askConfirm }: { view: string; data: WorkspaceData; setData: React.Dispatch<React.SetStateAction<WorkspaceData>>; update: (next: (current: WorkspaceData) => WorkspaceData, action: string, detail: string) => void; log: (action: string, detail: string) => void; session: Session | null; askConfirm: (confirmation: Confirmation) => void }) {
  const role = session?.data?.role ?? "SCHOOL_ADMIN";
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [studentName, setStudentName] = useState(""); const [studentClass, setStudentClass] = useState(data.classes[0]?.name ?? ""); const [studentGender, setStudentGender] = useState("Female");
  const [staffName, setStaffName] = useState(""); const [staffEmail, setStaffEmail] = useState(""); const [staffRole, setStaffRole] = useState("Teacher");
  const [className, setClassName] = useState(""); const [classLevel, setClassLevel] = useState("Lower secondary"); const [subjectName, setSubjectName] = useState(""); const [subjectClass, setSubjectClass] = useState(data.classes[0]?.name ?? "");
  const [selectedSubject, setSelectedSubject] = useState(data.subjects[0]?.id ?? ""); const [requestTitle, setRequestTitle] = useState("");
  const [feeInput, setFeeInput] = useState(String(data.tuition)); const [paidInput, setPaidInput] = useState("");
  const [profile, setProfile] = useState(data.profile);
  const [parentChildId, setParentChildId] = useState("");
  useEffect(() => { setProfile(data.profile); }, [data.profile]);
  useEffect(() => { if (data.classes.length && !data.classes.some((item) => item.name === studentClass)) setStudentClass(data.classes[0]!.name); }, [data.classes, studentClass]);
  useEffect(() => { if (data.classes.length && !data.classes.some((item) => item.name === subjectClass)) setSubjectClass(data.classes[0]!.name); }, [data.classes, subjectClass]);
  const pageSize = 10;
  const filteredStudents = useMemo(() => data.students.filter((student) => `${student.name} ${student.matricule} ${student.className}`.toLowerCase().includes(query.toLowerCase())), [data.students, query]);
  const pagedStudents = filteredStudents.slice((page - 1) * pageSize, page * pageSize);
  function flash(text: string) { setNotice(text); window.setTimeout(() => setNotice(""), 2200); }
  function addStudent(event: React.FormEvent) { event.preventDefault(); if (!studentName.trim()) return; const id = uid(); update((current) => ({ ...current, students: [...current.students, { id, name: studentName.trim(), matricule: `ST-${String(Date.now()).slice(-5)}`, gender: studentGender, className: studentClass }] }), "Student added", studentName.trim()); setStudentName(""); flash("Learner added"); }
  function removeStudent(student: Student) { askConfirm({ title: "Remove learner?", description: `${student.name} will be removed from the learner register.`, actionLabel: "Remove learner", onConfirm: () => update((current) => ({ ...current, students: current.students.filter((item) => item.id !== student.id) }), "Student removed", student.name) }); }
  function addStaff(event: React.FormEvent) { event.preventDefault(); if (!staffName.trim() || !staffEmail.trim()) return; update((current) => ({ ...current, staff: [...current.staff, { id: uid(), name: staffName.trim(), email: staffEmail.trim(), role: staffRole }] }), "Staff member added", staffName.trim()); setStaffName(""); setStaffEmail(""); flash("Staff member added"); }
  function removeStaff(member: Staff) { askConfirm({ title: "Remove staff member?", description: `${member.name} will be removed from the staff directory.`, actionLabel: "Remove staff", onConfirm: () => update((current) => ({ ...current, staff: current.staff.filter((item) => item.id !== member.id) }), "Staff member removed", member.name) }); }
  function addClass(event: React.FormEvent) { event.preventDefault(); if (!className.trim() || data.classes.some((item) => item.name.toLowerCase() === className.trim().toLowerCase())) return; const item = { id: uid(), name: className.trim(), level: classLevel }; update((current) => ({ ...current, classes: [...current.classes, item] }), "Class created", item.name); setClassName(""); setStudentClass(item.name); setSubjectClass(item.name); flash("Class created"); }
  function addSubject(event: React.FormEvent) { event.preventDefault(); if (!subjectName.trim()) return; const code = subjectName.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 4).toUpperCase(); const item = { id: uid(), code, name: subjectName.trim(), className: subjectClass }; update((current) => ({ ...current, subjects: [...current.subjects, item] }), "Subject created", item.name); setSubjectName(""); setSelectedSubject(item.id); flash("Subject created"); }
  function saveFee(event: React.FormEvent) { event.preventDefault(); const amount = Number(feeInput); if (!Number.isFinite(amount) || amount < 0) return; update((current) => ({ ...current, tuition: amount }), "Fee schedule updated", `${amount.toLocaleString()} XAF`); flash("Fee schedule saved"); }
  function recordPayment(student: Student) { const amount = Number(paidInput); if (!amount || amount < 0) { flash("Enter a payment amount"); return; } update((current) => ({ ...current, fees: { ...current.fees, [student.id]: Math.min(current.tuition, (current.fees[student.id] ?? 0) + amount) } }), "Fee payment recorded", `${student.name} · ${amount.toLocaleString()} XAF`); setPaidInput(""); }
  function addRequest(event: React.FormEvent) { event.preventDefault(); if (!requestTitle.trim()) return; const item = { id: uid(), title: requestTitle.trim(), status: "Open", added: new Date().toISOString() }; update((current) => ({ ...current, requests: [item, ...current.requests] }), "Request created", item.title); setRequestTitle(""); flash("Request created"); }
  const title = view === "Account" ? "Account settings" : view;
  const toolbar = <div className="module-heading"><div><h1>{title}</h1><p>Manage {title.toLowerCase()} for {data.profile.name}.</p></div>{notice && <span className="module-notice" role="status"><Check size={15} />{notice}</span>}</div>;

  if (view === "Students" && (role === "BURSAR" || role === "EXAM_OFFICER")) return <>{toolbar}<section className="workspace-surface module-card"><div className="module-list-heading"><h2>{role === "BURSAR" ? "Learner lookup" : "Class rosters"} <span>{data.students.length}</span></h2><label className="table-search"><Search size={15} /><input aria-label="Search learners" placeholder="Search name, ID or class" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label></div><p className="module-help">{role === "BURSAR" ? "Read-only learner details for matching fee accounts." : "Read-only roster details for examination review."}</p><table className="module-table"><thead><tr><th>Student</th><th>Matricule</th><th>Class</th>{role === "BURSAR" && <th>Fee balance</th>}</tr></thead><tbody>{pagedStudents.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.matricule}</td><td>{item.className}</td>{role === "BURSAR" && <td>{Math.max(0, data.tuition - (data.fees[item.id] ?? 0)).toLocaleString()} XAF</td>}</tr>)}</tbody></table>{!pagedStudents.length && <p className="module-empty">No learners match your search.</p>}<Pagination page={page} total={Math.max(1, Math.ceil(filteredStudents.length / pageSize))} setPage={setPage} /></section></>;
  if (view === "School fees" && role === "PRINCIPAL") { const collected = Object.values(data.fees).reduce((sum, amount) => sum + amount, 0); const outstanding = data.students.reduce((sum, item) => sum + Math.max(0, data.tuition - (data.fees[item.id] ?? 0)), 0); return <>{toolbar}<section className="workspace-surface module-card"><h2>Finance oversight</h2><p className="module-help">Read-only school fee totals and learner balances.</p><div className="result-summary"><span><strong>{data.tuition.toLocaleString()}</strong><small>Annual tuition (XAF)</small></span><span><strong>{collected.toLocaleString()}</strong><small>Collected (XAF)</small></span><span><strong>{outstanding.toLocaleString()}</strong><small>Outstanding (XAF)</small></span></div></section><section className="workspace-surface module-card"><div className="module-list-heading"><h2>Learner balances</h2><label className="table-search"><Search size={15} /><input aria-label="Search learners" placeholder="Search name, ID or class" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label></div><table className="module-table"><thead><tr><th>Learner</th><th>Class</th><th>Collected</th><th>Balance</th></tr></thead><tbody>{pagedStudents.map((student) => <tr key={student.id}><td><strong>{student.name}</strong></td><td>{student.className}</td><td>{(data.fees[student.id] ?? 0).toLocaleString()} XAF</td><td>{Math.max(0, data.tuition - (data.fees[student.id] ?? 0)).toLocaleString()} XAF</td></tr>)}</tbody></table>{!pagedStudents.length && <p className="module-empty">No learners match your search.</p>}<Pagination page={page} total={Math.max(1, Math.ceil(filteredStudents.length / pageSize))} setPage={setPage} /></section></>; }
  if (view === "Students") return <>{toolbar}<section className="workspace-surface module-card"><h2>Add learner</h2><form className="module-form" onSubmit={addStudent}><label>Full name<input value={studentName} onChange={(event) => setStudentName(event.target.value)} placeholder="Learner name" required /></label><label>Class<select value={studentClass} onChange={(event) => setStudentClass(event.target.value)}>{data.classes.map((item) => <option key={item.id}>{item.name}</option>)}</select></label><label>Gender<select value={studentGender} onChange={(event) => setStudentGender(event.target.value)}><option>Female</option><option>Male</option></select></label><button className="module-primary"><Plus size={16} />Add learner</button></form></section><section className="workspace-surface module-card"><div className="module-list-heading"><h2>Learner register <span>{data.students.length}</span></h2><label className="table-search"><Search size={15} /><input aria-label="Search learners" placeholder="Search name, ID or class" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label></div><table className="module-table"><thead><tr><th>Student</th><th>Matricule</th><th>Class</th><th>Gender</th><th /></tr></thead><tbody>{pagedStudents.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.matricule}</td><td>{item.className}</td><td>{item.gender}</td><td><button className="row-action danger" aria-label={`Remove ${item.name}`} onClick={() => removeStudent(item)}><Trash2 size={15} /></button></td></tr>)}</tbody></table>{!pagedStudents.length && <p className="module-empty">No learners match your search.</p>}<Pagination page={page} total={Math.max(1, Math.ceil(filteredStudents.length / pageSize))} setPage={setPage} /></section></>;
  if (view === "Staff") return <>{toolbar}<section className="workspace-surface module-card"><h2>Add staff member</h2><form className="module-form" onSubmit={addStaff}><label>Full name<input value={staffName} onChange={(event) => setStaffName(event.target.value)} required /></label><label>Email<input type="email" value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} required /></label><label>Role<select value={staffRole} onChange={(event) => setStaffRole(event.target.value)}>{["Teacher", "School administrator", "Principal", "Examination officer", "Bursar"].map((role) => <option key={role}>{role}</option>)}</select></label><button className="module-primary"><Plus size={16} />Add staff</button></form></section><section className="workspace-surface module-card"><h2>Staff directory <span className="count-pill">{data.staff.length}</span></h2><table className="module-table"><thead><tr><th>Staff member</th><th>Email</th><th>Role</th><th /></tr></thead><tbody>{data.staff.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td>{item.role}</td><td><button className="row-action danger" aria-label={`Remove ${item.name}`} onClick={() => removeStaff(item)}><Trash2 size={15} /></button></td></tr>)}</tbody></table></section></>;
  if (view === "Academic setup") return <>{toolbar}<div className="module-columns"><section className="workspace-surface module-card"><h2>Classes</h2><form className="module-form" onSubmit={addClass}><label>Class name<input value={className} onChange={(event) => setClassName(event.target.value)} placeholder="Form 5A" required /></label><label>Level<select value={classLevel} onChange={(event) => setClassLevel(event.target.value)}><option>Lower secondary</option><option>Upper secondary</option><option>Primary</option><option>Nursery</option></select></label><button className="module-primary"><Plus size={16} />Add class</button></form><div className="module-records">{data.classes.map((item) => <div className="module-record" key={item.id}><span><strong>{item.name}</strong><small>{item.level} · {data.students.filter((student) => student.className === item.name).length} learners</small></span><button className="row-action danger" aria-label={`Remove ${item.name}`} onClick={() => askConfirm({ title: "Remove class?", description: `${item.name} will be removed from academic setup.`, actionLabel: "Remove class", onConfirm: () => update((current) => ({ ...current, classes: current.classes.filter((entry) => entry.id !== item.id) }), "Class removed", item.name) })}><Trash2 size={15} /></button></div>)}</div></section><section className="workspace-surface module-card"><h2>Subjects</h2><form className="module-form" onSubmit={addSubject}><label>Subject name<input value={subjectName} onChange={(event) => setSubjectName(event.target.value)} required /></label><label>Class<select value={subjectClass} onChange={(event) => setSubjectClass(event.target.value)}>{data.classes.map((item) => <option key={item.id}>{item.name}</option>)}</select></label><button className="module-primary"><Plus size={16} />Add subject</button></form><div className="module-records">{data.subjects.map((item) => <div className="module-record" key={item.id}><span><strong>{item.name}</strong><small>{item.code} · {item.className}</small></span><button className="row-action danger" aria-label={`Remove ${item.name}`} onClick={() => askConfirm({ title: "Remove subject?", description: `${item.name} will be removed from academic setup.`, actionLabel: "Remove subject", onConfirm: () => update((current) => ({ ...current, subjects: current.subjects.filter((entry) => entry.id !== item.id) }), "Subject removed", item.name) })}><Trash2 size={15} /></button></div>)}</div></section></div></>;
  if (view === "Marks entry") { const subjectOptions = data.subjects.filter((item) => role !== "TEACHER" || ["Form 1A", "Form 2A"].includes(item.className)); const subject = subjectOptions.find((item) => item.id === selectedSubject) ?? subjectOptions[0]; const students = data.students.filter((item) => item.className === subject?.className); return <>{toolbar}<section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>Assessment marks</h2><p>{data.resultsPublished ? "Published results are locked. Ask an authorized leader to reopen them before editing." : role === "TEACHER" ? "Only your assigned classes are shown. Scores are entered out of 20." : "Scores are entered out of 20."}</p></div><label>Subject<select value={subject?.id ?? ""} onChange={(event) => setSelectedSubject(event.target.value)}>{subjectOptions.map((item) => <option key={item.id} value={item.id}>{item.className} · {item.name}</option>)}</select></label></div><table className="module-table"><thead><tr><th>Learner</th><th>Matricule</th><th>Score / 20</th><th>Grade</th></tr></thead><tbody>{students.map((student) => { const key = `${student.id}:${subject?.id}`; const score = data.marks[key] ?? 0; return <tr key={student.id}><td><strong>{student.name}</strong></td><td>{student.matricule}</td><td><input className="score-input" type="number" min="0" max="20" step="0.5" disabled={data.resultsPublished} aria-label={`${student.name} score`} value={score} onChange={(event) => { const value = Number(event.target.value); setData((current) => ({ ...current, marks: { ...current.marks, [key]: value } })); }} onBlur={() => log("Mark saved", `${student.name} · ${subject?.name}`)} /></td><td><span className={`grade-chip ${score >= 10 ? "pass" : "fail"}`}>{score >= 16 ? "A" : score >= 14 ? "B" : score >= 12 ? "C" : score >= 10 ? "D" : "F"}</span></td></tr>; })}</tbody></table>{!students.length && <p className="module-empty">Add learners to this class to enter marks.</p>}<p className="module-help">Changes save automatically on this device.</p></section></>; }
  if (view === "Results" && role === "PARENT") { const children = data.students.filter((student) => ["Aline Manga", "Brice Njoya"].includes(student.name)); const child = children.find((student) => student.id === parentChildId) ?? children[0]; const subjects = child ? data.subjects.filter((subject) => subject.className === child.className) : []; return <>{toolbar}<section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>Published report</h2><p>Choose a linked child to review their latest published report.</p></div><span className={`status-chip ${data.resultsPublished ? "pass" : ""}`}>{data.resultsPublished ? "Published" : "Awaiting publication"}</span></div>{children.length > 1 && <label className="parent-child-select">Child<select value={child?.id ?? ""} onChange={(event) => setParentChildId(event.target.value)}>{children.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.className}</option>)}</select></label>}{!data.resultsPublished ? <p className="module-empty">The school has not published this result run yet.</p> : child ? <><div className="account-card"><span className="profile-avatar">{child.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><span><strong>{child.name}</strong><small>{child.matricule} · {child.className}</small></span></div><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Subject</th><th>Score</th><th>Grade</th></tr></thead><tbody>{subjects.map((subject) => { const score = data.marks[`${child.id}:${subject.id}`] ?? 0; return <tr key={subject.id}><td><strong>{subject.name}</strong></td><td>{score} / 20</td><td><span className={`grade-chip ${score >= 10 ? "pass" : "fail"}`}>{score >= 16 ? "A" : score >= 14 ? "B" : score >= 12 ? "C" : score >= 10 ? "D" : "F"}</span></td></tr>; })}</tbody></table></div></> : <p className="module-empty">No learners are linked to this family account.</p>}</section></>; }
  if (view === "Results") { const visibleClasses = role === "TEACHER" ? data.classes.filter((item) => ["Form 1A", "Form 2A"].includes(item.name)) : data.classes; const canPublish = role === "SCHOOL_ADMIN" || role === "PRINCIPAL"; const classAverages = visibleClasses.map((schoolClass) => { const students = data.students.filter((item) => item.className === schoolClass.name); const subjectIds = data.subjects.filter((item) => item.className === schoolClass.name).map((item) => item.id); const scores = students.flatMap((student) => subjectIds.map((subjectId) => data.marks[`${student.id}:${subjectId}`]).filter((score) => score !== undefined)); return { schoolClass, count: students.length, average: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0 }; }); return <>{toolbar}<section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>{role === "EXAM_OFFICER" ? "Results review" : "Class performance"}</h2><p>{data.resultsPublished ? "Results are published." : "Computed from recorded subject marks."}{role === "EXAM_OFFICER" ? " You can review completeness; approval and publication are restricted." : ""}</p></div>{canPublish && <button className="module-primary" onClick={() => { const publish = () => { const published = !data.resultsPublished; update((current) => ({ ...current, resultsPublished: published }), published ? "Results published" : "Results reopened", "Class performance"); flash(published ? "Results published" : "Results reopened"); }; if (data.resultsPublished) askConfirm({ title: "Reopen results?", description: "Published results will return to editing and will no longer be marked as published.", actionLabel: "Reopen results", onConfirm: publish }); else publish(); }}><ClipboardCheck size={16} />{data.resultsPublished ? "Reopen results" : "Publish results"}</button>}</div><table className="module-table"><thead><tr><th>Class</th><th>Learners</th><th>Class average</th><th>Outcome</th></tr></thead><tbody>{classAverages.map(({ schoolClass, count, average }) => <tr key={schoolClass.id}><td><strong>{schoolClass.name}</strong><small>{schoolClass.level}</small></td><td>{count}</td><td>{average.toFixed(1)} / 20</td><td><span className={`grade-chip ${average >= 10 ? "pass" : "fail"}`}>{average >= 10 ? "On track" : "Needs review"}</span></td></tr>)}</tbody></table><div className="result-summary"><span><strong>{classAverages.reduce((sum, item) => sum + item.count, 0)}</strong><small>Learners</small></span><span><strong>{Object.keys(data.marks).length}</strong><small>Marks recorded</small></span><span><strong>{classAverages.length ? (classAverages.reduce((sum, item) => sum + item.average, 0) / classAverages.length).toFixed(1) : "0.0"}</strong><small>Overall average</small></span></div></section></>; }
  if (view === "Documents") return <>{toolbar}<section className="workspace-surface module-card"><h2>School documents</h2><label className="upload-drop"><FileText size={22} /><strong>Add a document</strong><small>Choose a file from this device (up to 2 MB)</small><input type="file" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 2 * 1024 * 1024) { flash("Files must be 2 MB or smaller"); event.currentTarget.value = ""; return; } const bytes = new Uint8Array(await file.arrayBuffer()); let binary = ""; bytes.forEach((byte) => { binary += String.fromCharCode(byte); }); const item = { id: uid(), name: file.name, size: file.size, mimeType: file.type || "application/octet-stream", content: btoa(binary), added: new Date().toISOString() }; update((current) => ({ ...current, documents: [item, ...current.documents] }), "Document added", file.name); flash("Document added"); event.currentTarget.value = ""; }} /></label><div className="module-records">{data.documents.length ? data.documents.map((item) => <div className="module-record" key={item.id}><span><strong>{item.name}</strong><small>{(item.size / 1024).toFixed(0)} KB · {dateLabel(item.added)}</small></span><span className="record-actions"><a className="row-action" aria-label={`Download ${item.name}`} href={`data:${item.mimeType};base64,${item.content}`} download={item.name}><FileText size={15} /></a><button className="row-action danger" aria-label={`Remove ${item.name}`} onClick={() => askConfirm({ title: "Remove document?", description: `${item.name} will be removed from school documents.`, actionLabel: "Remove document", onConfirm: () => update((current) => ({ ...current, documents: current.documents.filter((entry) => entry.id !== item.id) }), "Document removed", item.name) })}><Trash2 size={15} /></button></span></div>) : <p className="module-empty">No documents have been added.</p>}</div></section></>;
  if (view === "School fees") { const outstanding = data.students.reduce((sum, item) => sum + Math.max(0, data.tuition - (data.fees[item.id] ?? 0)), 0); return <>{toolbar}<section className="workspace-surface module-card"><h2>Fee schedule</h2><form className="module-form" onSubmit={saveFee}><label>Annual tuition (XAF)<input type="number" min="0" value={feeInput} onChange={(event) => setFeeInput(event.target.value)} /></label><button className="module-primary"><Check size={16} />Save schedule</button></form><div className="result-summary"><span><strong>{data.tuition.toLocaleString()}</strong><small>Annual tuition (XAF)</small></span><span><strong>{Object.values(data.fees).reduce((sum, amount) => sum + amount, 0).toLocaleString()}</strong><small>Collected (XAF)</small></span><span><strong>{outstanding.toLocaleString()}</strong><small>Outstanding (XAF)</small></span></div></section><section className="workspace-surface module-card"><div className="module-list-heading"><h2>Learner fee accounts</h2><label className="payment-entry">Payment amount<input type="number" min="1" value={paidInput} onChange={(event) => setPaidInput(event.target.value)} placeholder="XAF" /></label></div><table className="module-table"><thead><tr><th>Learner</th><th>Class</th><th>Paid</th><th>Balance</th><th /></tr></thead><tbody>{data.students.map((student) => { const paid = data.fees[student.id] ?? 0; const balance = Math.max(0, data.tuition - paid); return <tr key={student.id}><td><strong>{student.name}</strong></td><td>{student.className}</td><td>{paid.toLocaleString()} XAF</td><td>{balance.toLocaleString()} XAF</td><td><button className="row-action" aria-label={`Record payment for ${student.name}`} onClick={() => recordPayment(student)}><Plus size={16} /></button></td></tr>; })}</tbody></table></section></>; }
  if (view === "School profile") return <>{toolbar}<section className="workspace-surface module-card"><h2>Institution details</h2><form className="profile-form" onSubmit={(event) => { event.preventDefault(); update((current) => ({ ...current, profile }), "School profile updated", profile.name); flash("Profile updated"); }}><label>Institution name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required /></label><label>Institution code<input value={profile.code} onChange={(event) => setProfile({ ...profile, code: event.target.value })} required /></label><label>Town<input value={profile.town} onChange={(event) => setProfile({ ...profile, town: event.target.value })} /></label><label>Region<input value={profile.region} onChange={(event) => setProfile({ ...profile, region: event.target.value })} /></label><button className="module-primary"><Check size={16} />Save changes</button></form></section></>;
  if (view === "Requests") return <>{toolbar}<section className="workspace-surface module-card"><h2>Create request</h2><form className="module-form request-form" onSubmit={addRequest}><label>Request details<input value={requestTitle} onChange={(event) => setRequestTitle(event.target.value)} placeholder="Describe what needs attention" required /></label><button className="module-primary"><Plus size={16} />Create request</button></form></section><section className="workspace-surface module-card"><h2>Requests <span className="count-pill">{data.requests.length}</span></h2><div className="module-records">{data.requests.map((item) => <div className="module-record" key={item.id}><span><strong>{item.title}</strong><small>{dateLabel(item.added)}</small></span><button className={`status-chip ${item.status === "Resolved" ? "pass" : ""}`} onClick={() => { const status = item.status === "Resolved" ? "Open" : "Resolved"; update((current) => ({ ...current, requests: current.requests.map((entry) => entry.id === item.id ? { ...entry, status } : entry) }), "Request status changed", `${item.title} · ${status}`); }}>{item.status}</button></div>)}</div></section></>;
  if (view === "Audit log") return <>{toolbar}<section className="workspace-surface module-card"><h2>Recent changes</h2>{data.audit.length ? <table className="module-table"><thead><tr><th>Action</th><th>Details</th><th>Time</th></tr></thead><tbody>{data.audit.map((event) => <tr key={event.id}><td><strong>{event.action}</strong></td><td>{event.detail}</td><td>{new Date(event.time).toLocaleString()}</td></tr>)}</tbody></table> : <p className="module-empty">Changes made in this workspace will appear here.</p>}</section></>;
  return <>{toolbar}<section className="workspace-surface module-card profile-overview"><div className="modern-profile-head"><span className="modern-profile-avatar">{(session?.data?.fullName ?? "ST").split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><div><h2>{session?.data?.fullName ?? "School account"}</h2><p>{session?.data?.email}</p><span className="role-pill">{roleLabels[session?.data?.role ?? ""] ?? "School account"}</span></div></div><div className="profile-detail-grid"><div><small>Institution</small><strong>{data.profile.name}</strong></div><div><small>Account status</small><strong>Active</strong></div><div><small>Access role</small><strong>{roleLabels[session?.data?.role ?? ""] ?? "School account"}</strong></div></div><p className="module-help">Your account is managed by {data.profile.name}. Contact the school office for sign-in or access changes.</p></section></>;
}

function Pagination({ page, total, setPage }: { page: number; total: number; setPage: (value: number) => void }) { return <div className="module-pagination"><span>Page {page} of {total}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button disabled={page >= total} onClick={() => setPage(page + 1)}>Next</button></div></div>; }
