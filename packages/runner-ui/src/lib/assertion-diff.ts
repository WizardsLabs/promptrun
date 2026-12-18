import type { AssertionResult, TestCaseResult } from "./types";

/** How an assertion changed between run A (current) and run B (baseline). */
export type AssertionDiffKind =
  | "regressed"
  | "fixed"
  | "still-failing"
  | "still-passing"
  | "score-changed"
  | "added"
  | "removed";

export interface AssertionPair {
  name: string;
  a?: AssertionResult;
  b?: AssertionResult;
  kind: AssertionDiffKind;
}

export interface AssertionDiffSummary {
  regressed: number;
  fixed: number;
  stillFailing: number;
  stillPassing: number;
  scoreChanged: number;
  added: number;
  removed: number;
  /** Assertions that failed on either side or changed pass/fail / score. */
  noteworthy: number;
}

const KIND_PRIORITY: Record<AssertionDiffKind, number> = {
  regressed: 0,
  "still-failing": 1,
  fixed: 2,
  "score-changed": 3,
  added: 4,
  removed: 5,
  "still-passing": 6,
};

function stableJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return String(value);
  }
}

function samePayload(a?: AssertionResult, b?: AssertionResult): boolean {
  if (!a || !b) return false;
  return (
    a.passed === b.passed &&
    a.score === b.score &&
    stableJson(a.expected) === stableJson(b.expected) &&
    stableJson(a.actual) === stableJson(b.actual) &&
    (a.explanation ?? "") === (b.explanation ?? "")
  );
}

/**
 * Pair assertions from two case results by name.
 * Highlights regressions (passed in B → failed in A) and related deltas.
 */
export function diffAssertions(
  aAssertions: AssertionResult[] = [],
  bAssertions: AssertionResult[] = [],
): AssertionPair[] {
  const aMap = new Map(aAssertions.map((x) => [x.name, x]));
  const bMap = new Map(bAssertions.map((x) => [x.name, x]));
  const names = Array.from(new Set([...aMap.keys(), ...bMap.keys()])).sort();

  return names.map((name) => {
    const a = aMap.get(name);
    const b = bMap.get(name);

    let kind: AssertionDiffKind;
    if (a && !b) kind = "added";
    else if (!a && b) kind = "removed";
    else if (a && b && a.passed === false && b.passed === true) kind = "regressed";
    else if (a && b && a.passed === true && b.passed === false) kind = "fixed";
    else if (a && b && a.passed === false && b.passed === false)
      kind = "still-failing";
    else if (a && b && a.passed === true && b.passed === true) {
      kind = samePayload(a, b) ? "still-passing" : "score-changed";
    } else {
      kind = "still-passing";
    }

    return { name, a, b, kind };
  });
}

export function summarizeAssertionDiffs(
  pairs: AssertionPair[],
): AssertionDiffSummary {
  const summary: AssertionDiffSummary = {
    regressed: 0,
    fixed: 0,
    stillFailing: 0,
    stillPassing: 0,
    scoreChanged: 0,
    added: 0,
    removed: 0,
    noteworthy: 0,
  };

  for (const p of pairs) {
    switch (p.kind) {
      case "regressed":
        summary.regressed += 1;
        break;
      case "fixed":
        summary.fixed += 1;
        break;
      case "still-failing":
        summary.stillFailing += 1;
        break;
      case "still-passing":
        summary.stillPassing += 1;
        break;
      case "score-changed":
        summary.scoreChanged += 1;
        break;
      case "added":
        summary.added += 1;
        break;
      case "removed":
        summary.removed += 1;
        break;
    }
  }

  summary.noteworthy =
    summary.regressed +
    summary.fixed +
    summary.stillFailing +
    summary.scoreChanged +
    summary.added +
    summary.removed;

  return summary;
}

/** Failed on either side, or pass/fail / score changed — what to show expanded. */
export function isNoteworthyAssertion(kind: AssertionDiffKind): boolean {
  return kind !== "still-passing";
}

export function sortAssertionPairs(pairs: AssertionPair[]): AssertionPair[] {
  return [...pairs].sort(
    (x, y) => KIND_PRIORITY[x.kind] - KIND_PRIORITY[y.kind] || x.name.localeCompare(y.name),
  );
}

export interface CaseAssertionDiff {
  caseId: string;
  title: string;
  a?: TestCaseResult;
  b?: TestCaseResult;
  pairs: AssertionPair[];
  summary: AssertionDiffSummary;
}

export function diffCaseAssertions(
  a?: TestCaseResult,
  b?: TestCaseResult,
): CaseAssertionDiff | null {
  if (!a && !b) return null;
  const pairs = sortAssertionPairs(
    diffAssertions(a?.assertions ?? [], b?.assertions ?? []),
  );
  return {
    caseId: a?.id ?? b!.id,
    title: a?.title ?? b!.title,
    a,
    b,
    pairs,
    summary: summarizeAssertionDiffs(pairs),
  };
}
