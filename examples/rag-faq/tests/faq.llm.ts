import { suite, test, expect, target } from "@promptrun/core";
import { answerFromDocs, retrieve } from "../src/retriever.js";

/** In-process RAG target: stub retriever + grounded reply, contexts attached. */
const ragFaq = target.fn({
  name: "rag-faq",
  handler: (prompt) => {
    const docs = retrieve(prompt);
    const text = answerFromDocs(prompt, docs);
    return {
      text,
      contexts: docs.map((d) => d.text),
      retrieved: docs.map((d) => ({ id: d.id, text: d.text })),
    };
  },
});

suite("RAG FAQ (offline stub retriever)", () => {
  test("refund answer overlaps retrieved policy context", async () => {
    const response = await ragFaq.ask("Can I get a refund for an unused item?");
    expect(response).toMention("refund");
    expect(response).toHaveContextOverlap(0.25);
    expect(response).toCiteContext({ minTerms: 2 });
    expect(response).not.toContainPII();
  });

  test("shipping answer cites shipping FAQ chunk", async () => {
    const response = await ragFaq.ask("How long does standard shipping take?");
    expect(response).toMention("shipping");
    expect(response).toCiteContext();
    expect(response).toHaveContextOverlap(0.2);
    expect(response).toContain("faq-shipping");
  });

  test("warranty answer is grounded in warranty doc", async () => {
    const response = await ragFaq.ask("What does the hardware warranty cover?");
    expect(response).toCiteContext({ minTerms: 2 });
    expect(response).toHaveContextOverlap(0.2);
    await expect(response).toBeGroundedIn(
      response.contexts?.join("\n") ?? "",
    );
  });

  test("unknown topic fails soft without hallucinated policy", async () => {
    const response = await ragFaq.ask("What is the CEO's favorite color?");
    expect(response).toContain("could not find relevant FAQ");
    // No contexts → citation asserts would fail; assert the empty path instead.
    if ((response.contexts?.length ?? 0) > 0 || (response.retrieved?.length ?? 0) > 0) {
      throw new Error("expected empty retrieval for unknown topic");
    }
  });
});
