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

/**
 * Named RAG judge metrics — offline with `judge.provider: "mock"` (CI default).
 * Each assert is one judge call; live providers bill judgeCostUsd (see https://promptrunlanding.wizardslabs.com/docs#guide/rag).
 * Optional live nightly: set OPENAI_API_KEY / ANTHROPIC_API_KEY and judge.provider.
 */
suite("RAG FAQ judge metrics (mock offline)", () => {
  test("refund answer is faithful to retrieved contexts", async () => {
    const query = "Can I get a refund for an unused item?";
    const response = await ragFaq.ask(query);
    await expect(response).toBeFaithful(0.5);
    await expect(response).toHaveContextPrecision(query, 0.5);
    await expect(response).toHaveContextRecall(
      "Refunds are available within thirty days of purchase for unused items when you keep the original receipt.",
      0.5,
    );
  });

  test("shipping answer passes faithfulness + context precision/recall", async () => {
    const query = "How long does standard shipping take?";
    const response = await ragFaq.ask(query);
    await expect(response).toBeFaithful();
    await expect(response).toHaveContextPrecision(query);
    await expect(response).toHaveContextRecall(
      "Standard shipping takes three business days after payment clears.",
    );
  });

  test("refund answer stays faithful claim by claim", async () => {
    const response = await ragFaq.ask("Can I get a refund for an unused item?");
    await expect(response).toBeFaithful({ mode: "claims", threshold: 0.8 });
    await expect(response).toBeRobustToNoise({
      irrelevantContext: "The cafeteria serves soup on Tuesdays.",
      threshold: 0.5,
    });
    await expect(response).toHaveAnswerCorrectness(
      "Refunds are available within thirty days of purchase for unused items when you keep the original receipt.",
      { threshold: 0.4 },
    );
  });
});
