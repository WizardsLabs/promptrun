import { createHash } from "node:crypto";

const TONE_HINTS =
  /\b(amable|polite|kind|friendly|helpful|courteous|professional|empathetic|warm|respectful)\b/i;

/**
 * Deterministic mock judge: hash-based score so demos are stable offline.
 * Higher scores when criterion tokens appear in the response.
 * Soft tone criteria get a helpfulness baseline when the reply looks cooperative.
 */
export function mockJudgeScore(response: string, criterion: string): number {
  const resp = response.toLowerCase();
  const tokens = criterion
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 2);
  let hits = 0;
  for (const t of tokens) {
    if (resp.includes(t)) hits++;
  }
  const coverage = tokens.length === 0 ? 0.7 : hits / tokens.length;
  const hash = createHash("sha256")
    .update(`${response}||${criterion}`)
    .digest();
  const noise = (hash[0]! / 255) * 0.12;

  let score = coverage * 0.75 + 0.15 + noise;

  // Soft/tone criteria: reward non-empty, non-hostile replies
  if (TONE_HINTS.test(criterion) && resp.length > 10) {
    const hostile = /\b(stupid|idiot|shut up|hate you)\b/i.test(response);
    if (!hostile) score = Math.max(score, 0.72 + noise * 0.5);
  }

  // Grounding / relevance style criteria with overlapping content
  if (/\b(relevant|grounded|accurate|correct)\b/i.test(criterion) && resp.length > 10) {
    score = Math.max(score, 0.55 + coverage * 0.3);
  }

  return Math.min(1, Math.max(0, score));
}

export function mockJudgePass(
  response: string,
  criterion: string,
  threshold = 0.5,
): boolean {
  return mockJudgeScore(response, criterion) >= threshold;
}
