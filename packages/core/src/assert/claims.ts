/** Split an answer into claim sentences for claim-level faithfulness. */
export function splitClaims(answer: string): string[] {
  return answer
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 2);
}

/** Offline: a claim is supported when most of its content tokens appear in context. */
export function mockClaimSupported(claim: string, context: string): boolean {
  const claimTokens = tokens(claim);
  if (claimTokens.length === 0) return true;
  const ctx = context.toLowerCase();
  const hits = claimTokens.filter((t) => ctx.includes(t)).length;
  return hits / claimTokens.length >= 0.5;
}

export function tokenOverlap(answer: string, corpus: string): number {
  const answerTokens = tokens(answer);
  if (answerTokens.length === 0) return 0;
  const ctx = corpus.toLowerCase();
  const hits = answerTokens.filter((t) => ctx.includes(t)).length;
  return hits / answerTokens.length;
}
