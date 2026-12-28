import assert from "node:assert/strict";
import test from "node:test";
import { assignCompetitionRanks, calculateWeightedAverage, canSaveMark, transitionResultRun } from "../src/index.ts";

const policy = { resultMaximum: 20, passingMark: 10, roundingPlaces: 2, absentAsZero: true, missingAsZero: false };

test("normalizes different assessment maxima, applies weights, and distinguishes an absent zero from a missing mark", () => {
  const result = calculateWeightedAverage([
    { score: 15, status: "SCORED", maximum: 20, weight: 1 },
    { score: 30, status: "SCORED", maximum: 40, weight: 2 },
  ], policy);
  assert.deepEqual(result, { average: 15, complete: true, countedWeight: 3, excludedCount: 0 });
  const missing = calculateWeightedAverage([{ score: null, status: "MISSING", maximum: 20, weight: 1 }], policy);
  assert.equal(missing.complete, false);
  assert.equal(missing.average, null);
  const absent = calculateWeightedAverage([{ score: null, status: "ABSENT", maximum: 20, weight: 1 }], policy);
  assert.equal(absent.average, 0);
  assert.equal(absent.complete, true);
});

test("exempt work does not enter the denominator and an all-exempt subject has no average", () => {
  assert.equal(calculateWeightedAverage([{ score: null, status: "EXEMPT", maximum: 20, weight: 3 }], policy).average, null);
  assert.equal(calculateWeightedAverage([
    { score: 12, status: "SCORED", maximum: 20, weight: 1 },
    { score: null, status: "EXEMPT", maximum: 20, weight: 4 },
  ], policy).average, 12);
});

test("rejects scores above maximum and nonpositive coefficients/weights", () => {
  assert.throws(() => calculateWeightedAverage([{ score: 21, status: "SCORED", maximum: 20, weight: 1 }], policy), RangeError);
  assert.throws(() => calculateWeightedAverage([{ score: 10, status: "SCORED", maximum: 20, weight: 0 }], policy), RangeError);
});

test("assigns competition ranks to tied complete results and excludes incomplete learners", () => {
  const ranked = assignCompetitionRanks([{ id: "a", average: 18, complete: true }, { id: "b", average: 16, complete: true }, { id: "c", average: 16, complete: true }, { id: "d", average: null, complete: false }]);
  assert.deepEqual(ranked.map((item) => item.rank), [1, 2, 2, null]);
});

test("only school leadership approves, publishes, or reopens; reopening requires a reason", () => {
  assert.equal(transitionResultRun("SUBMITTED", "approve", "PRINCIPAL").status, "APPROVED");
  assert.throws(() => transitionResultRun("SUBMITTED", "approve", "EXAM_OFFICER"));
  assert.throws(() => transitionResultRun("PUBLISHED", "reopen", "SCHOOL_ADMIN"));
  assert.deepEqual(transitionResultRun("PUBLISHED", "reopen", "SCHOOL_ADMIN", "Correction requested"), { status: "DRAFT", versionIncrement: 1, reason: "Correction requested" });
});

test("a mark editor must have the right role, assignment, and unlocked result run", () => {
  assert.equal(canSaveMark("DRAFT", "TEACHER", true), true);
  assert.equal(canSaveMark("DRAFT", "TEACHER", false), false);
  assert.equal(canSaveMark("APPROVED", "SCHOOL_ADMIN", true), false);
  assert.equal(canSaveMark("DRAFT", "BURSAR", true), false);
});
