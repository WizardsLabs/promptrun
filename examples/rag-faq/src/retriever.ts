/**
 * Offline stub retriever — keyword match over a tiny FAQ corpus.
 * No embeddings, network, or vector store.
 */

export interface FaqDoc {
  id: string;
  text: string;
  keywords: string[];
}

export const FAQ_CORPUS: FaqDoc[] = [
  {
    id: "faq-returns",
    text: "Refunds are available within thirty days of purchase for unused items when you keep the original receipt.",
    keywords: ["refund", "return", "thirty", "receipt"],
  },
  {
    id: "faq-shipping",
    text: "Standard shipping takes three business days after payment clears. Express shipping arrives next business day.",
    keywords: ["shipping", "delivery", "business", "express"],
  },
  {
    id: "faq-warranty",
    text: "Hardware carries a twelve-month limited warranty covering manufacturing defects, not accidental damage.",
    keywords: ["warranty", "hardware", "defect", "manufacturing"],
  },
];

export function retrieve(query: string, limit = 2): FaqDoc[] {
  const q = query.toLowerCase();
  const scored = FAQ_CORPUS.map((doc) => {
    const hits = doc.keywords.filter((k) => q.includes(k)).length;
    const textHit = doc.text
      .toLowerCase()
      .split(/\W+/)
      .some((w) => w.length > 4 && q.includes(w));
    return { doc, score: hits + (textHit ? 0.5 : 0) };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((x) => x.doc);
}

/** Build a grounded answer from retrieved docs (deterministic stub generator). */
export function answerFromDocs(query: string, docs: FaqDoc[]): string {
  if (docs.length === 0) {
    return "I could not find relevant FAQ context for that question.";
  }
  const primary = docs[0]!;
  const q = query.toLowerCase();
  if (q.includes("refund") || q.includes("return")) {
    return `According to ${primary.id}: ${primary.text}`;
  }
  if (q.includes("ship") || q.includes("deliver")) {
    return `Shipping FAQ (${primary.id}): ${primary.text}`;
  }
  if (q.includes("warrant")) {
    return `Warranty note (${primary.id}): ${primary.text}`;
  }
  return `Based on ${primary.id}: ${primary.text}`;
}
