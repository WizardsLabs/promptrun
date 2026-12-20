/**
 * Data-driven suite: one test per row of dataset/faq.jsonl.
 * `test.each` accepts a JSONL path, so the dataset file stays the source of
 * truth and adding a row adds a test. Swap the offline stub for your real
 * RAG or app target.
 */
import { suite, test, expect, target } from "@wizardslabs/promptrun";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Row = {
  id?: string;
  question: string;
  context: string | string[];
  expect?: string;
};

const DATASET = join(dirname(fileURLToPath(import.meta.url)), "../dataset/faq.jsonl");

// The offline stub answers from the dataset context so the example runs without a model.
const rows = readFileSync(DATASET, "utf8")
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line) as Row);
const byQuestion = new Map(rows.map((row) => [row.question, row]));

const faqBot = target.fn({
  name: "faq-stub",
  handler: (prompt) => {
    const row = byQuestion.get(prompt);
    const contexts = row ? [row.context].flat() : [];
    return {
      text: contexts.length
        ? `Based on the knowledge base: ${contexts.join(" ")}`
        : "No matching context.",
      contexts,
    };
  },
});

suite("FAQ dataset", () => {
  test.each(DATASET)("answers from the knowledge base", async (row: Row) => {
    const response = await faqBot.ask(row.question);
    expect(response).toHaveContextOverlap(0.15);
    expect(response).toCiteContext({ minTerms: 1 });
    expect(response).not.toContainPII();
    if (row.expect) expect(response).toMention(row.expect);
  });
});
