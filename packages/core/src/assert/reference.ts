/** Deterministic reference-answer helpers used by expect graders. */

export function levenshtein(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  const rows = left.length + 1;
  const cols = right.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) dp[i]![0] = i;
  for (let j = 0; j < cols; j++) dp[0]![j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
    }
  }
  return dp[left.length]![right.length]!;
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 0);
}

function lcsLength(a: string[], b: string[]): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1]![j - 1]! + 1
          : Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!);
    }
  }
  return dp[a.length]![b.length]!;
}

/** ROUGE-L F1 over word tokens. */
export function rougeL(candidate: string, reference: string): number {
  const cand = tokens(candidate);
  const ref = tokens(reference);
  if (cand.length === 0 && ref.length === 0) return 1;
  if (cand.length === 0 || ref.length === 0) return 0;
  const lcs = lcsLength(cand, ref);
  const precision = lcs / cand.length;
  const recall = lcs / ref.length;
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

export type FactualityLabel = "A" | "B" | "C" | "D" | "E";

export const FACTUALITY_PASS: ReadonlySet<FactualityLabel> = new Set([
  "A",
  "B",
  "C",
  "E",
]);

/**
 * Offline factuality label from token overlap.
 * A subset, B superset, C same details, D contradiction, E immaterial difference.
 */
export function mockFactualityLabel(
  answer: string,
  reference: string,
): { label: FactualityLabel; rationale: string } {
  const ans = new Set(tokens(answer).filter((t) => t.length > 2));
  const ref = new Set(tokens(reference).filter((t) => t.length > 2));
  const contradiction =
    (/\b(cannot|can't|denied|not eligible|no refund)\b/i.test(answer) &&
      /\b(refund|eligible|approved|within)\b/i.test(reference)) ||
    (/\b(refund|eligible|approved)\b/i.test(answer) &&
      /\b(cannot|can't|denied|not eligible|no refund)\b/i.test(reference));
  if (contradiction) {
    return {
      label: "D",
      rationale: "mock factuality: answer contradicts the reference",
    };
  }
  const ansInRef = [...ans].every((t) => ref.has(t));
  const refInAns = [...ref].every((t) => ans.has(t));
  if (ansInRef && refInAns) {
    return { label: "C", rationale: "mock factuality: same reference details" };
  }
  if (ansInRef && ans.size > 0) {
    return {
      label: "A",
      rationale: "mock factuality: answer is a subset of the reference",
    };
  }
  if (refInAns && ref.size > 0) {
    return {
      label: "B",
      rationale: "mock factuality: answer is a superset of the reference",
    };
  }
  let shared = 0;
  for (const t of ans) if (ref.has(t)) shared += 1;
  const overlap = ans.size === 0 ? 0 : shared / ans.size;
  if (overlap >= 0.5) {
    return {
      label: "E",
      rationale: "mock factuality: differences do not change the facts",
    };
  }
  return {
    label: "D",
    rationale: "mock factuality: answer does not match the reference facts",
  };
}

export function mockClosedQA(
  answer: string,
  expected: string,
): { passed: boolean; score: number; rationale: string } {
  const ans = answer.toLowerCase();
  const needles = tokens(expected).filter((t) => t.length > 2);
  const hits = needles.filter((t) => ans.includes(t)).length;
  const score = needles.length === 0 ? 0 : hits / needles.length;
  return {
    passed: score >= 0.6,
    score,
    rationale:
      score >= 0.6
        ? "mock closed QA: answer covers the expected facts"
        : "mock closed QA: answer misses the expected facts",
  };
}
