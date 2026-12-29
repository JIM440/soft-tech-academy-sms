"use client";

import { useEffect, useState } from "react";

type OptionData = { sections: { id: string; name: string }[]; classes: { id: string; name: string; level: string; sectionId: string | null }[]; academicYears: { id: string; name: string; active: boolean; sectionId: string | null }[] };
type CouncilRow = { enrollmentId: string; studentId: string; matricule: string; fullName: string; overallPercent: number | null; overallGrade: string | null; rank: number | null; promotionEligible: boolean; suggestedAction: "PROMOTE" | "REPEAT" | "GRADUATE"; suggestedClassId: string | null; suggestedClassName: string | null };
type Preview = { sectionId: string; classId: string; className: string; sourceAcademicYearId: string; sourceAcademicYear: string; destinationAcademicYearId: string; destinationAcademicYear: string; resultRunId: string; resultStatus: string; resultPeriod: string; sourceSnapshotVersion: number; rows: CouncilRow[] };
type DecisionDraft = { action: CouncilRow["suggestedAction"] | "TRANSFER"; targetSectionId?: string | undefined; targetClassId?: string | undefined; targetAcademicYearId?: string | undefined; note: string };
type SessionRow = { id: string; sectionId: string; sourceSnapshotVersion: number; createdAt: string; sourceClass: { name: string }; sourceAcademicYear: { name: string }; destinationAcademicYear: { name: string }; _count: { decisions: number } };

export function ClassCouncilPanel({ sectionId, classes, academicYears }: { sectionId: string; classes: { id: string; name: string; level: string }[]; academicYears: { id: string; name: string; active: boolean }[] }) {
  const [options, setOptions] = useState<OptionData>({ sections: [], classes: [], academicYears: [] });
  const [classId, setClassId] = useState("");
  const [sourceYearId, setSourceYearId] = useState("");
  const [destinationYearId, setDestinationYearId] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DecisionDraft>>({});
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadSessions() {
    try { const response = await fetch("/api/school/v1/academic/councils", { cache: "no-store" }); const result = await response.json() as { data?: SessionRow[] }; if (response.ok && result.data) setSessions(result.data); }
    catch { setError("Could not load previous council decisions."); }
  }
  useEffect(() => {
    void fetch("/api/school/v1/results/options", { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: OptionData }; if (response.ok && result.data) setOptions(result.data); }).catch(() => setError("Could not load transfer destinations."));
    void loadSessions();
  }, []);

  async function createPreview() {
    setBusy("preview"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/school/v1/academic/councils/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sectionId, classId, academicYearId: sourceYearId, destinationAcademicYearId: destinationYearId }) });
      const result = await response.json() as { data?: Preview; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Could not prepare the council preview.");
      setPreview(result.data);
      setDrafts(Object.fromEntries(result.data.rows.map((row) => [row.enrollmentId, { action: row.suggestedAction, targetSectionId: sectionId, targetClassId: row.suggestedClassId ?? undefined, targetAcademicYearId: row.suggestedAction === "GRADUATE" ? undefined : destinationYearId, note: "" }])));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not prepare the council preview."); }
    finally { setBusy(""); }
  }

  function setAction(row: CouncilRow, action: DecisionDraft["action"]) {
    const targetClassId = action === "GRADUATE" ? undefined : action === "REPEAT" ? classId : action === "PROMOTE" ? row.suggestedClassId ?? undefined : undefined;
    setDrafts((current) => ({ ...current, [row.enrollmentId]: { ...current[row.enrollmentId]!, action, targetSectionId: action === "TRANSFER" ? "" : sectionId, targetClassId, targetAcademicYearId: action === "GRADUATE" ? undefined : action === "TRANSFER" ? "" : destinationYearId, note: current[row.enrollmentId]?.note ?? "" } }));
  }

  async function commit() {
    if (!preview) return;
    setBusy("commit"); setError(""); setNotice("");
    try {
      const response = await fetch("/api/school/v1/academic/councils", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sectionId: preview.sectionId, classId: preview.classId, academicYearId: preview.sourceAcademicYearId, destinationAcademicYearId: preview.destinationAcademicYearId, sourceSnapshotVersion: preview.sourceSnapshotVersion, decisions: preview.rows.map((row) => ({ enrollmentId: row.enrollmentId, ...drafts[row.enrollmentId] })) }) });
      const result = await response.json() as { data?: { decisionCount: number; sessionId: string }; message?: string };
      if (!response.ok || !result.data) throw new Error(result.message ?? "Council decisions could not be committed.");
      setNotice(`${result.data.decisionCount} decisions recorded in session ${result.data.sessionId}.`); setPreview(null); await loadSessions();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Council decisions could not be committed."); }
    finally { setBusy(""); }
  }

  const hasInvalidDraft = Boolean(preview?.rows.some((row) => {
    const draft = drafts[row.enrollmentId];
    if (!draft?.note.trim()) return true;
    return draft.action !== "GRADUATE" && (!draft.targetSectionId || !draft.targetClassId || !draft.targetAcademicYearId);
  }));

  return <section className="workspace-surface module-card"><div className="module-list-heading"><div><h2>Class council and year rollover</h2><p>Preview decisions from an approved result snapshot. Promotion, repeat, transfer, and graduation create an auditable enrollment history.</p></div></div>
    {error && <p className="workspace-error" role="alert">{error}</p>}{notice && <p className="module-notice" role="status">{notice}</p>}
    {!preview && <div className="result-actions"><label>Source class<select value={classId} onChange={(event) => setClassId(event.target.value)}><option value="">Select class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select></label><label>Completed academic year<select value={sourceYearId} onChange={(event) => setSourceYearId(event.target.value)}><option value="">Select source year</option>{academicYears.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Rollover year<select value={destinationYearId} onChange={(event) => setDestinationYearId(event.target.value)}><option value="">Select next year</option>{academicYears.filter((item) => item.id !== sourceYearId).map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? " · active" : ""}</option>)}</select></label><button className="module-primary" type="button" disabled={busy === "preview" || !classId || !sourceYearId || !destinationYearId} onClick={() => void createPreview()}>{busy === "preview" ? "Preparing…" : "Preview council"}</button></div>}
    {preview && <><p className="module-help">{preview.className} · {preview.sourceAcademicYear} → {preview.destinationAcademicYear} · {preview.resultPeriod} approved result v{preview.sourceSnapshotVersion}. Review and add a reason to every decision before applying the rollover.</p><div className="module-table-wrap"><table className="module-table"><thead><tr><th>Learner</th><th>Approved result</th><th>Suggested outcome</th><th>Council decision</th><th>Destination</th><th>Reason</th></tr></thead><tbody>{preview.rows.map((row) => { const draft = drafts[row.enrollmentId]; const targetClasses = draft?.action === "TRANSFER" ? options.classes.filter((item) => item.sectionId === draft.targetSectionId) : classes; const targetYears = options.academicYears.filter((item) => item.sectionId === (draft?.targetSectionId ?? sectionId)); return <tr key={row.enrollmentId}><td>{row.fullName}<small>{row.matricule}</small></td><td>{row.overallPercent === null ? "—" : `${row.overallPercent.toFixed(1)}%`}{row.overallGrade ? ` · ${row.overallGrade}` : ""}{row.rank ? ` · rank ${row.rank}` : ""}</td><td>{row.suggestedAction}{row.suggestedClassName ? ` · ${row.suggestedClassName}` : ""}</td><td><select value={draft?.action ?? row.suggestedAction} onChange={(event) => setAction(row, event.target.value as DecisionDraft["action"])}><option value="PROMOTE">Promote</option><option value="REPEAT">Repeat</option><option value="TRANSFER">Transfer</option><option value="GRADUATE">Graduate</option></select></td><td>{draft?.action !== "GRADUATE" && <>{draft?.action === "TRANSFER" && <select aria-label={`Destination section for ${row.fullName}`} value={draft.targetSectionId ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [row.enrollmentId]: { ...current[row.enrollmentId]!, targetSectionId: event.target.value, targetClassId: "", targetAcademicYearId: "" } }))}><option value="">Choose section</option>{options.sections.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}<select aria-label={`Destination class for ${row.fullName}`} value={draft?.targetClassId ?? ""} onChange={(event) => { const selectedClass = options.classes.find((item) => item.id === event.target.value); setDrafts((current) => ({ ...current, [row.enrollmentId]: { ...current[row.enrollmentId]!, targetSectionId: selectedClass?.sectionId ?? sectionId, targetClassId: event.target.value, targetAcademicYearId: current[row.enrollmentId]?.action === "TRANSFER" ? "" : destinationYearId } })); }}><option value="">Choose class</option>{targetClasses.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select><select aria-label={`Destination year for ${row.fullName}`} value={draft?.targetAcademicYearId ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [row.enrollmentId]: { ...current[row.enrollmentId]!, targetAcademicYearId: event.target.value } }))}><option value="">Choose year</option>{targetYears.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></>}</td><td><input aria-label={`Council reason for ${row.fullName}`} required minLength={3} maxLength={500} value={draft?.note ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [row.enrollmentId]: { ...current[row.enrollmentId]!, note: event.target.value } }))} placeholder="Decision reason" /></td></tr>; })}</tbody></table></div><div className="result-actions"><button type="button" className="module-secondary" disabled={busy === "commit"} onClick={() => setPreview(null)}>Cancel preview</button><button type="button" className="module-primary" disabled={busy === "commit" || hasInvalidDraft || !preview.rows.length} onClick={() => void commit()}>{busy === "commit" ? "Recording decisions…" : "Commit council decisions"}</button></div></>}
    <section className="module-card"><h3>Recent council sessions</h3>{sessions.length ? <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Class</th><th>Years</th><th>Result version</th><th>Decisions</th><th>Recorded</th></tr></thead><tbody>{sessions.filter((item) => item.sectionId === sectionId).map((item) => <tr key={item.id}><td>{item.sourceClass.name}</td><td>{item.sourceAcademicYear.name} → {item.destinationAcademicYear.name}</td><td>v{item.sourceSnapshotVersion}</td><td>{item._count.decisions}</td><td>{new Date(item.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <p className="module-empty">No council sessions have been recorded in this school yet.</p>}</section>
  </section>;
}
