"use client";

import { useEffect, useState } from "react";
import { ClassCouncilPanel } from "./class-council-panel";

type Section = { id: string; name: string; educationLevel: "PRIMARY" | "SECONDARY"; subsystem: "ANGLOPHONE" | "FRANCOPHONE"; defaultDocumentLanguage: "en" | "fr"; configurationReviewed: boolean };
type Review = { id: string; targetType: string; targetId: string };
type State = { academicSetupReviewRequired: boolean; sections: Section[]; pendingBackfill: Review[] };
type Structure = {
  classes: { id: string; name: string; level: string; classTeacherId: string | null; classTeacher: { fullName: string } | null }[];
  academicYears: { id: string; name: string; active: boolean }[];
  subjects: { id: string; code: string; name: string }[];
  teachers: { id: string; fullName: string }[];
  offerings: { id: string; classId: string; subjectId: string; teacherId: string | null; teacher: { fullName: string } | null; schoolClass: { name: string }; subject: { name: string } }[];
  periods: { id: string; name: string; kind: string; academicYearId: string; academicYear: { name: string } }[];
  assessments: { id: string; name: string; periodId: string; offeringId: string }[];
  gradingPolicies: { id: string; version: number; assessmentMode: "NUMERIC" | "COMPETENCY" | "MIXED"; createdAt: string; config: { passingPercent: number; promotionPassPercent: number; honourRoll?: { enabled: boolean; minimumPercent: number; minimumRank: number | null; requiresPromotionEligibility: boolean }; gradeBands: { label: string; minimumPercent: number }[]; competencyLevels: { code: string; label: string; rank: number; percentValue: number }[] } }[];
  academicComments: { id: string; code: string; language: "en" | "fr"; minimumPercent: number; maximumPercent: number; text: string }[];
};
const empty: State = { academicSetupReviewRequired: true, sections: [], pendingBackfill: [] };

export function AcademicSetupPanel({ role }: { role: string }) {
  const [state, setState] = useState<State>(empty);
  const [sectionId, setSectionId] = useState("");
  const [structure, setStructure] = useState<Structure | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [sectionName, setSectionName] = useState("");
  const [educationLevel, setEducationLevel] = useState<"PRIMARY" | "SECONDARY">("SECONDARY");
  const [subsystem, setSubsystem] = useState<"ANGLOPHONE" | "FRANCOPHONE">("ANGLOPHONE");
  const [language, setLanguage] = useState<"en" | "fr">("en");
  const [className, setClassName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [yearName, setYearName] = useState("");
  const [yearStart, setYearStart] = useState("");
  const [yearEnd, setYearEnd] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [periodName, setPeriodName] = useState("");
  const [periodKind, setPeriodKind] = useState("TERM");
  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [coefficient, setCoefficient] = useState("1");
  const [assessmentName, setAssessmentName] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [offeringId, setOfferingId] = useState("");
  const [maxMark, setMaxMark] = useState("20");
  const [reviewNote, setReviewNote] = useState("");
  const [assessmentMode, setAssessmentMode] = useState<"NUMERIC" | "COMPETENCY" | "MIXED">("NUMERIC");
  const [passingPercent, setPassingPercent] = useState("50");
  const [promotionPassPercent, setPromotionPassPercent] = useState("50");
  const [gradeBandsText, setGradeBandsText] = useState("A:80,B:70,C:60,D:50,F:0");
  const [competenciesText, setCompetenciesText] = useState("BE:Beginning:0,DE:Developing:33,ME:Meeting:67,EE:Exceeding:100");
  const [honourEnabled, setHonourEnabled] = useState(false);
  const [honourMinimum, setHonourMinimum] = useState("80");
  const [honourRank, setHonourRank] = useState("");
  const [honourRequiresPromotion, setHonourRequiresPromotion] = useState(false);
  const [commentCode, setCommentCode] = useState("");
  const [commentLanguage, setCommentLanguage] = useState<"en" | "fr">("en");
  const [commentMin, setCommentMin] = useState("0");
  const [commentMax, setCommentMax] = useState("100");
  const [commentText, setCommentText] = useState("");
  const canManage = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";

  async function load() {
    try {
      const response = await fetch("/api/school/v1/academic/sections", { cache: "no-store" });
      const result = await response.json() as { data?: State; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load academic sections.");
      setState(result.data);
      setSectionId((current) => current || result.data!.sections[0]?.id || "");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load academic sections."); }
  }
  async function loadStructure(id: string) {
    if (!id) { setStructure(null); return; }
    try {
      const response = await fetch("/api/school/v1/academic/sections/" + id + "/structure", { cache: "no-store" });
      const result = await response.json() as { data?: Structure; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not load section structure.");
      setStructure(result.data);
      setYearId((old) => old || result.data!.academicYears.find((item) => item.active)?.id || result.data!.academicYears[0]?.id || "");
      setClassId((old) => old || result.data!.classes[0]?.id || "");
      setSubjectId((old) => old || result.data!.subjects[0]?.id || "");
      setPeriodId((old) => old || result.data!.periods[0]?.id || "");
      setOfferingId((old) => old || result.data!.offerings[0]?.id || "");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not load section structure."); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { void loadStructure(sectionId); }, [sectionId]);
  async function save(path: string, method: "POST" | "PATCH", body: unknown, key: string): Promise<boolean> {
    setBusy(key); setError("");
    try {
      const response = await fetch("/api/school/v1/academic/sections" + path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Academic setup could not be saved.");
      await load();
      if (sectionId) await loadStructure(sectionId);
      return true;
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Academic setup could not be saved."); return false; }
    finally { setBusy(""); }
  }
  function submit(path: string, body: unknown, key: string, clear: () => void) {
    return (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); void save("/" + sectionId + "/" + path, "POST", body, key).then((saved) => { if (saved) clear(); }); };
  }
  function saveGradingPolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const gradeBands = gradeBandsText.split(",").map((entry) => { const [label, threshold] = entry.split(":"); return { label: label?.trim() ?? "", minimumPercent: Number(threshold) }; });
    const competencyLevels = competenciesText.split(",").map((entry, index) => { const [code, label, percent] = entry.split(":"); return { code: code?.trim() ?? "", label: label?.trim() ?? "", rank: index + 1, percentValue: Number(percent) }; });
    void save("/" + sectionId + "/grading-policies", "POST", { assessmentMode, passingPercent: Number(passingPercent), promotionPassPercent: Number(promotionPassPercent), gradeBands, competencyLevels, honourRoll: { enabled: honourEnabled, minimumPercent: Number(honourMinimum), minimumRank: honourRank ? Number(honourRank) : null, requiresPromotionEligibility: honourRequiresPromotion } }, "grading-policy");
  }
  return <><div className="module-toolbar"><div><h1>Academic sections</h1><p>Configure primary and secondary curricula within this institution.</p></div><button type="button" className="module-secondary" onClick={() => void load()}>Refresh</button></div>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {state.academicSetupReviewRequired && <section className="workspace-surface module-card"><h2>Legacy academic setup needs review</h2><p className="module-help">Existing academic records remain unassigned because their curriculum could not be safely inferred. Create the correct section, then map classes and years before related records.</p><span className="status-chip">{state.pendingBackfill.length} records need review</span>{canManage && state.sections.length > 0 && <div className="module-columns">{state.pendingBackfill.map((item) => <form className="module-form" key={item.id} onSubmit={(event) => { event.preventDefault(); const target = mapping[item.id]; if (target) void save("/" + target + "/assign", "PATCH", { targetType: item.targetType, targetId: item.targetId }, item.id); }}><h3>{item.targetType}</h3><label>Assign to section<select value={mapping[item.id] ?? ""} onChange={(event) => setMapping((current) => ({ ...current, [item.id]: event.target.value }))}><option value="">Choose section</option>{state.sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label><button className="module-secondary" disabled={!mapping[item.id] || busy === item.id}>Assign record</button></form>)}</div>}</section>}
    {canManage && <section className="workspace-surface module-card"><h2>Create academic section</h2><form className="module-form" onSubmit={(event) => { event.preventDefault(); void save("", "POST", { name: sectionName, educationLevel, subsystem, defaultDocumentLanguage: language }, "section").then((saved) => { if (saved) setSectionName(""); }); }}><label>Name<input required minLength={2} maxLength={120} value={sectionName} onChange={(event) => setSectionName(event.target.value)} placeholder="Anglophone Primary" /></label><label>Level<select value={educationLevel} onChange={(event) => setEducationLevel(event.target.value as typeof educationLevel)}><option value="PRIMARY">Primary</option><option value="SECONDARY">Secondary</option></select></label><label>Curriculum<select value={subsystem} onChange={(event) => setSubsystem(event.target.value as typeof subsystem)}><option value="ANGLOPHONE">Anglophone</option><option value="FRANCOPHONE">Francophone</option></select></label><label>Report language<select value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}><option value="en">English</option><option value="fr">French</option></select></label><button className="module-primary" disabled={busy === "section"}>Create section</button></form></section>}
    <section className="workspace-surface module-card"><h2>Active sections</h2>{state.sections.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Section</th><th>Level</th><th>Curriculum</th><th>Reports</th><th>Configuration</th></tr></thead><tbody>{state.sections.map((section) => <tr key={section.id}><td><strong>{section.name}</strong></td><td>{section.educationLevel}</td><td>{section.subsystem}</td><td>{section.defaultDocumentLanguage.toUpperCase()}</td><td><span className={section.configurationReviewed ? "status-chip pass" : "status-chip"}>{section.configurationReviewed ? "Reviewed" : "Needs review"}</span>{canManage && !section.configurationReviewed && state.pendingBackfill.length === 0 && <div className="result-actions"><input aria-label={"Review note for " + section.name} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="Validation note" /><button className="module-secondary" type="button" disabled={busy === section.id || reviewNote.trim().length < 5} onClick={() => void save("/" + section.id + "/review-configuration", "POST", { note: reviewNote }, section.id)}>Mark reviewed</button></div>}</td></tr>)}</tbody></table></div> : <p className="module-empty">No academic sections have been created.</p>}</section>
    {canManage && state.sections.length > 0 && <section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>Academic structure</h2><p>Each record belongs to the selected section.</p></div><label>Section<select value={sectionId} onChange={(event) => setSectionId(event.target.value)}>{state.sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label></div>
      <div className="module-columns">
        <form className="module-form" onSubmit={submit("classes", { name: className, level: classLevel }, "class", () => { setClassName(""); setClassLevel(""); })}><h3>Add class</h3><label>Name<input required maxLength={80} value={className} onChange={(event) => setClassName(event.target.value)} /></label><label>Level<input required maxLength={32} value={classLevel} onChange={(event) => setClassLevel(event.target.value)} /></label><button className="module-primary" disabled={busy === "class"}>Add class</button></form>
        <form className="module-form" onSubmit={submit("years", { name: yearName, startsOn: yearStart, endsOn: yearEnd, active: true }, "year", () => { setYearName(""); setYearStart(""); setYearEnd(""); })}><h3>Add academic year</h3><label>Label<input required maxLength={32} value={yearName} onChange={(event) => setYearName(event.target.value)} /></label><label>Starts<input required type="date" value={yearStart} onChange={(event) => setYearStart(event.target.value)} /></label><label>Ends<input required type="date" value={yearEnd} onChange={(event) => setYearEnd(event.target.value)} /></label><button className="module-primary" disabled={busy === "year"}>Add active year</button></form>
        <form className="module-form" onSubmit={submit("subjects", { code: subjectCode, name: subjectName }, "subject", () => { setSubjectCode(""); setSubjectName(""); })}><h3>Add subject</h3><label>Code<input required maxLength={32} value={subjectCode} onChange={(event) => setSubjectCode(event.target.value)} /></label><label>Name<input required maxLength={120} value={subjectName} onChange={(event) => setSubjectName(event.target.value)} /></label><button className="module-primary" disabled={busy === "subject"}>Add subject</button></form>
        <form className="module-form" onSubmit={submit("periods", { academicYearId: yearId, name: periodName, kind: periodKind }, "period", () => setPeriodName(""))}><h3>Add period</h3><label>Year<select required value={yearId} onChange={(event) => setYearId(event.target.value)}>{structure?.academicYears.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Name<input required maxLength={80} value={periodName} onChange={(event) => setPeriodName(event.target.value)} /></label><label>Kind<select value={periodKind} onChange={(event) => setPeriodKind(event.target.value)}><option>TERM</option><option>SEQUENCE</option><option>SEMESTER</option><option>ANNUAL</option><option>CUSTOM</option></select></label><button className="module-primary" disabled={busy === "period"}>Add period</button></form>
        <form className="module-form" onSubmit={submit("offerings", { classId, subjectId, teacherId: teacherId || undefined, coefficient: Number(coefficient), maxMark: 20 }, "offering", () => undefined)}><h3>Add subject offering</h3><label>Class<select required value={classId} onChange={(event) => setClassId(event.target.value)}>{structure?.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Subject<select required value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>{structure?.subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Teacher<select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}><option value="">Unassigned</option>{structure?.teachers.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}</select></label><label>Coefficient<input required type="number" min="0.01" step="0.01" value={coefficient} onChange={(event) => setCoefficient(event.target.value)} /></label><button className="module-primary" disabled={busy === "offering" || !structure?.classes.length || !structure?.subjects.length}>Add offering</button></form>
        <form className="module-form" onSubmit={submit("assessments", { periodId, offeringId, name: assessmentName, maxMark: Number(maxMark), weight: 1 }, "assessment", () => setAssessmentName(""))}><h3>Add assessment</h3><label>Period<select required value={periodId} onChange={(event) => setPeriodId(event.target.value)}>{structure?.periods.map((item) => <option key={item.id} value={item.id}>{item.academicYear.name} · {item.name}</option>)}</select></label><label>Offering<select required value={offeringId} onChange={(event) => setOfferingId(event.target.value)}>{structure?.offerings.map((item) => <option key={item.id} value={item.id}>{structure.classes.find((row) => row.id === item.classId)?.name} · {structure.subjects.find((row) => row.id === item.subjectId)?.name}</option>)}</select></label><label>Name<input required maxLength={120} value={assessmentName} onChange={(event) => setAssessmentName(event.target.value)} /></label><label>Maximum mark<input required type="number" min="0.01" step="0.01" value={maxMark} onChange={(event) => setMaxMark(event.target.value)} /></label><button className="module-primary" disabled={busy === "assessment" || !structure?.periods.length || !structure?.offerings.length}>Add assessment</button></form>
      </div>
      <section className="module-card"><h3>Grading and promotion policy</h3><p className="module-help">Each save creates a new policy version. Previous versions remain available for historical results.</p><form className="module-form" onSubmit={saveGradingPolicy}><label>Assessment mode<select value={assessmentMode} onChange={(event) => setAssessmentMode(event.target.value as typeof assessmentMode)}><option value="NUMERIC">Numeric marks</option><option value="COMPETENCY">Competency levels</option><option value="MIXED">Numeric and competency</option></select></label><label>Passing mark (%)<input required type="number" min="0" max="100" value={passingPercent} onChange={(event) => setPassingPercent(event.target.value)} /></label><label>Promotion pass requirement (%)<input required type="number" min="0" max="100" value={promotionPassPercent} onChange={(event) => setPromotionPassPercent(event.target.value)} /></label><label>Grade bands (label:minimum %, comma separated)<input required value={gradeBandsText} onChange={(event) => setGradeBandsText(event.target.value)} /></label><label>Competency levels (code:label:percent, comma separated)<input required value={competenciesText} onChange={(event) => setCompetenciesText(event.target.value)} /></label><label><input type="checkbox" checked={honourEnabled} onChange={(event) => setHonourEnabled(event.target.checked)} /> Enable honour roll</label>{honourEnabled && <><label>Minimum overall percentage<input type="number" min="0" max="100" value={honourMinimum} onChange={(event) => setHonourMinimum(event.target.value)} /></label><label>Maximum rank (optional)<input type="number" min="1" value={honourRank} onChange={(event) => setHonourRank(event.target.value)} placeholder="No rank limit" /></label><label><input type="checkbox" checked={honourRequiresPromotion} onChange={(event) => setHonourRequiresPromotion(event.target.checked)} /> Require promotion eligibility</label></>}<button className="module-primary" disabled={busy === "grading-policy"}>{busy === "grading-policy" ? "Saving…" : "Save new policy version"}</button></form>{structure?.gradingPolicies.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Version</th><th>Mode</th><th>Pass / promotion</th><th>Honour roll</th><th>Saved</th></tr></thead><tbody>{structure.gradingPolicies.map((policy) => <tr key={policy.id}><td>v{policy.version}</td><td>{policy.assessmentMode}</td><td>{policy.config.passingPercent}% / {policy.config.promotionPassPercent}%</td><td>{policy.config.honourRoll?.enabled ? `≥${policy.config.honourRoll.minimumPercent}%${policy.config.honourRoll.minimumRank ? ` · top ${policy.config.honourRoll.minimumRank}` : ""}` : "Off"}</td><td>{new Date(policy.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <p className="module-empty">No grading policy has been configured for this section.</p>}</section>
      <section className="module-card"><h3>Bilingual academic comment bank</h3><p className="module-help">Create parallel English and French comments for percentage ranges. The matching text is frozen into each approved result snapshot.</p><form className="module-form" onSubmit={(event) => { event.preventDefault(); void save("/" + sectionId + "/comments", "POST", { code: commentCode, language: commentLanguage, minimumPercent: Number(commentMin), maximumPercent: Number(commentMax), text: commentText }, "academic-comment").then((saved) => { if (saved) setCommentText(""); }); }}><label>Comment code<input required minLength={2} maxLength={40} value={commentCode} onChange={(event) => setCommentCode(event.target.value)} placeholder="STRONG_PROGRESS" /></label><label>Language<select value={commentLanguage} onChange={(event) => setCommentLanguage(event.target.value as "en" | "fr")}><option value="en">English</option><option value="fr">Français</option></select></label><label>From (%)<input type="number" min="0" max="100" value={commentMin} onChange={(event) => setCommentMin(event.target.value)} /></label><label>To (%)<input type="number" min="0" max="100" value={commentMax} onChange={(event) => setCommentMax(event.target.value)} /></label><label>Comment text<textarea required minLength={3} maxLength={1000} value={commentText} onChange={(event) => setCommentText(event.target.value)} /></label><button className="module-primary" disabled={busy === "academic-comment" || !sectionId}>{busy === "academic-comment" ? "Saving…" : "Save comment"}</button></form>{structure?.academicComments.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Code</th><th>Language</th><th>Range</th><th>Text</th></tr></thead><tbody>{structure.academicComments.map((item) => <tr key={item.id}><td>{item.code}</td><td>{item.language === "en" ? "English" : "Français"}</td><td>{item.minimumPercent}–{item.maximumPercent}%</td><td>{item.text}</td></tr>)}</tbody></table></div> : <p className="module-empty">No academic comments yet. Add English and French entries to enable bilingual snapshots.</p>}</section>
      <section className="module-card"><h3>Teacher assignments</h3>{structure?.offerings.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Class</th><th>Subject</th><th>Assigned teacher</th><th /></tr></thead><tbody>{structure.offerings.map((offering) => <tr key={offering.id}><td>{offering.schoolClass.name}</td><td>{offering.subject.name}</td><td><select aria-label={"Teacher for " + offering.schoolClass.name + " " + offering.subject.name} value={offering.teacherId ?? ""} onChange={(event) => void save("/" + sectionId + "/offerings/" + offering.id + "/teacher", "PATCH", { teacherId: event.target.value || null }, "teacher-" + offering.id)}><option value="">Unassigned</option>{structure.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}</select></td><td>{busy === "teacher-" + offering.id ? <span role="status">Saving…</span> : offering.teacher ? <span className="status-chip pass">Assigned</span> : <span className="status-chip">Unassigned</span>}</td></tr>)}</tbody></table></div> : <p className="module-empty">Add a class and subject offering to assign a teacher.</p>}</section>
      <ClassCouncilPanel sectionId={sectionId} classes={structure?.classes ?? []} academicYears={structure?.academicYears ?? []} />
      <section className="module-card"><h3>Class teachers</h3>{structure?.classes.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Class</th><th>Class teacher</th><th>Assignment status</th></tr></thead><tbody>{structure.classes.map((schoolClass) => <tr key={schoolClass.id}><td>{schoolClass.name}</td><td><select aria-label={"Class teacher for " + schoolClass.name} value={schoolClass.classTeacherId ?? ""} onChange={(event) => void save("/" + sectionId + "/classes/" + schoolClass.id + "/class-teacher", "PATCH", { teacherId: event.target.value || null }, "class-teacher-" + schoolClass.id)}><option value="">Unassigned</option>{structure.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}</select></td><td>{busy === "class-teacher-" + schoolClass.id ? <span role="status">Saving…</span> : schoolClass.classTeacher ? <span className="status-chip pass">Designated</span> : <span className="status-chip">Unassigned</span>}</td></tr>)}</tbody></table></div> : <p className="module-empty">Add a class to designate its class teacher.</p>}</section>
    </section>}
    {canManage && state.pendingBackfill.length > 0 && <section className="workspace-surface module-card"><h2>Resolve legacy records</h2><p className="module-help">Map classes and years first. Then map related records after checking that linked records belong to the same section.</p><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Record type</th><th>Record ID</th><th>Section</th><th /></tr></thead><tbody>{state.pendingBackfill.map((item) => <tr key={item.id}><td><strong>{item.targetType}</strong></td><td><code>{item.targetId}</code></td><td><select value={mapping[item.id] ?? ""} onChange={(event) => setMapping((old) => ({ ...old, [item.id]: event.target.value }))} aria-label={"Section for " + item.targetType}><option value="">Choose section</option>{state.sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></td><td><button className="module-secondary" disabled={!mapping[item.id] || busy === item.id} onClick={() => void save("/" + mapping[item.id] + "/assign", "PATCH", { targetType: item.targetType, targetId: item.targetId }, item.id)}>Assign</button></td></tr>)}</tbody></table></div></section>}
  </>;
}
