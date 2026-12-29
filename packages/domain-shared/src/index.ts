export * from "./cameroon-geography.js";

export type MarkStatus = "SCORED" | "ABSENT" | "EXEMPT" | "MISSING";
export type ResultRunStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "PUBLISHED" | "REOPENED";
export type SchoolRole = "SCHOOL_ADMIN" | "PRINCIPAL" | "EXAM_OFFICER" | "TEACHER" | "BURSAR";

export type GradePolicy = {
  /** Scale used for the displayed subject/result average, for example 20. */
  resultMaximum: number;
  passingMark: number;
  roundingPlaces: number;
  absentAsZero: boolean;
  missingAsZero: boolean;
};

export type AssessmentValue = { score: number | null; status: MarkStatus; maximum: number; weight: number };
export type AssessmentAverage = { average: number | null; complete: boolean; countedWeight: number; excludedCount: number };

function round(value: number, places: number) {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateWeightedAverage(values: AssessmentValue[], policy: GradePolicy): AssessmentAverage {
  if (!Number.isFinite(policy.resultMaximum) || policy.resultMaximum <= 0 || !Number.isFinite(policy.passingMark) || policy.passingMark < 0 || policy.passingMark > policy.resultMaximum || !Number.isInteger(policy.roundingPlaces) || policy.roundingPlaces < 0 || policy.roundingPlaces > 6) {
    throw new RangeError("Grade policy contains invalid limits");
  }
  let weightedTotal = 0;
  let countedWeight = 0;
  let excludedCount = 0;
  let complete = values.length > 0;
  for (const value of values) {
    if (!Number.isFinite(value.maximum) || value.maximum <= 0 || !Number.isFinite(value.weight) || value.weight <= 0) throw new RangeError("Assessment maximum and weight must be positive");
    if (value.status === "EXEMPT") { excludedCount += 1; continue; }
    let score: number;
    if (value.status === "SCORED") {
      if (value.score === null || !Number.isFinite(value.score) || value.score < 0 || value.score > value.maximum) throw new RangeError("Scored marks must be within the assessment maximum");
      score = value.score;
    } else if (value.status === "ABSENT" && policy.absentAsZero) score = 0;
    else if (value.status === "MISSING" && policy.missingAsZero) score = 0;
    else { complete = false; continue; }
    weightedTotal += (score / value.maximum) * policy.resultMaximum * value.weight;
    countedWeight += value.weight;
  }
  if (countedWeight === 0) return { average: null, complete: false, countedWeight: 0, excludedCount };
  const average = round(weightedTotal / countedWeight, policy.roundingPlaces);
  return { average: complete ? average : null, complete: complete && values.every((value) => value.status === "EXEMPT" || (value.status === "SCORED" && value.score !== null) || (value.status === "ABSENT" && policy.absentAsZero) || (value.status === "MISSING" && policy.missingAsZero)), countedWeight, excludedCount };
}

export type RankingCandidate = { id: string; average: number | null; complete: boolean };
export type RankedCandidate = RankingCandidate & { rank: number | null };
export function assignCompetitionRanks(candidates: RankingCandidate[], precision = 2): RankedCandidate[] {
  const rows: RankedCandidate[] = candidates.map((candidate) => ({ ...candidate, rank: null }));
  const order = rows.map((candidate, index) => ({ index, average: candidate.average })).filter((item): item is { index: number; average: number } => item.average !== null && rows[item.index]!.complete).sort((a, b) => b.average - a.average || a.index - b.index);
  let currentRank = 0;
  let position = 0;
  let last: number | null = null;
  for (const item of order) {
    position += 1;
    if (last === null || round(item.average, precision) !== round(last, precision)) { currentRank = position; last = item.average; }
    rows[item.index]!.rank = currentRank;
  }
  return rows;
}

export type RunAction = "submit" | "approve" | "publish" | "reopen";
export function transitionResultRun(status: ResultRunStatus, action: RunAction, role: SchoolRole, reason?: string) {
  const leadership = role === "SCHOOL_ADMIN" || role === "PRINCIPAL";
  if (action === "submit" && (status === "DRAFT" || status === "REOPENED") && (role === "EXAM_OFFICER" || leadership)) return { status: "SUBMITTED" as const, versionIncrement: 0 };
  if (action === "approve" && status === "SUBMITTED" && leadership) return { status: "APPROVED" as const, versionIncrement: 0 };
  if (action === "publish" && status === "APPROVED" && leadership) return { status: "PUBLISHED" as const, versionIncrement: 0 };
  if (action === "reopen" && status === "PUBLISHED" && leadership && reason?.trim()) return { status: "DRAFT" as const, versionIncrement: 1, reason: reason.trim() };
  throw new Error("The requested result-run transition is not permitted");
}

export function canSaveMark(status: ResultRunStatus, role: SchoolRole, assignedToOffering: boolean) {
  return assignedToOffering && (role === "TEACHER" || role === "EXAM_OFFICER" || role === "SCHOOL_ADMIN" || role === "PRINCIPAL") && (status === "DRAFT" || status === "REOPENED");
}
