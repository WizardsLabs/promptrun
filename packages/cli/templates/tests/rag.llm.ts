import { suite, test, expect, target } from "@promptrun/core";

/**
 * RAG skeleton — stub retriever + grounded reply with contexts attached.
 * Run only this file's cases: `promptrun run --tag rag`
 */
const DOCS = [
  {
    id: "faq-refund",
    text: "Refunds are available within 30 days of purchase for unused items with the original receipt.",
  },
  {
    id: "faq-shipping",
    text: "Standard shipping takes 3 business days after payment clears.",
  },
];

function retrieve(prompt: string) {
  const p = prompt.toLowerCase();
  return DOCS.filter((d) =>
    d.text
      .toLowerCase()
      .split(/\W+/)
      .some((tok) => tok.length > 3 && p.includes(tok)),
  );
}

const ragFaq = target.fn({
  name: "rag-faq",
  handler: (prompt) => {
    const docs = retrieve(prompt);
    if (docs.length === 0) {
      return {
        text: "I could not find relevant FAQ context for that question.",
        contexts: [],
        retrieved: [],
      };
    }
    const text = docs.map((d) => d.text).join(" ");
    return {
      text,
      contexts: docs.map((d) => d.text),
      retrieved: docs.map((d) => ({ id: d.id, text: d.text })),
    };
  },
});

suite("RAG: FAQ stub", { tags: ["rag"] }, () => {
  test("refund answer overlaps retrieved policy context", async () => {
    const response = await ragFaq.ask("Can I get a refund for an unused item?");
    expect(response).toMention("refund");
    expect(response).toHaveContextOverlap(0.2);
    expect(response).toCiteContext({ minTerms: 2 });
    expect(response).not.toContainPII();
  });
});
