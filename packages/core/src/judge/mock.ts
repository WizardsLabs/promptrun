import { createHash } from "node:crypto";

const TONE_HINTS =
  /\b(polite|kind|friendly|helpful|courteous|professional|empathetic|warm|respectful)\b/i;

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

  // Grounding / relevance / RAG-triad style criteria with overlapping content
  if (
    /\b(relevant|grounded|accurate|correct|faithful|faithfulness|precision|recall)\b/i.test(
      criterion,
    ) &&
    resp.length > 10
  ) {
    score = Math.max(score, 0.55 + coverage * 0.3);
  }

  // Faithfulness: reward answer tokens that also appear in CONTEXT block of criterion
  if (/\bfaithful(?:ness)?\b/i.test(criterion)) {
    const ctxMatch = criterion.match(/CONTEXT:\s*([\s\S]+)/i);
    if (ctxMatch?.[1]) {
      const ctxTokens = new Set(
        ctxMatch[1]
          .toLowerCase()
          .split(/\W+/)
          .filter((t) => t.length > 2),
      );
      const ansTokens = resp.split(/\W+/).filter((t) => t.length > 2);
      if (ansTokens.length > 0) {
        let shared = 0;
        for (const t of ansTokens) {
          if (ctxTokens.has(t)) shared += 1;
        }
        const overlap = shared / ansTokens.length;
        score = Math.max(score, 0.45 + overlap * 0.5);
      }
    }
  }

  // Context precision / recall: RESPONSE body is the context list; boost on query/reference overlap
  if (/\bcontext (?:precision|recall)\b/i.test(criterion)) {
    const qMatch = criterion.match(/(?:QUERY|REFERENCE):\s*([\s\S]+)/i);
    if (qMatch?.[1] && resp.length > 10) {
      const needleTokens = qMatch[1]
        .toLowerCase()
        .split(/\W+/)
        .filter((t) => t.length > 2);
      let hits = 0;
      for (const t of needleTokens) {
        if (resp.includes(t)) hits += 1;
      }
      const overlap =
        needleTokens.length === 0 ? 0.6 : hits / needleTokens.length;
      score = Math.max(score, 0.5 + overlap * 0.4);
    }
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
