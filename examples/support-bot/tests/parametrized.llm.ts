import { suite, test, expect, target } from "@promptrun/core";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: () =>
    "Yes — our refund policy allows returns within 30 days with a receipt.",
});

suite("Parametrized returns", () => {
  test.each([
    { prompt: "Can I get a refund?", keyword: "refund" },
    { prompt: "Can I return this?", keyword: "refund" },
  ])("inline cases", async (row) => {
    const response = await support.ask(row.prompt);
    expect(response).toMention(row.keyword);
    expect(response).not.toContainPII();
  });

  test.each(join(__dirname, "cases.json"))(
    "from json",
    async (row: { prompt: string; keyword: string }) => {
      const response = await support.ask(row.prompt);
      expect(response).toMention(row.keyword);
    },
  );

  test.each(join(__dirname, "cases.csv"))(
    "from csv",
    async (row: { prompt: string; expect: string }) => {
      const response = await support.ask(row.prompt);
      expect(response).toMention(row.expect);
    },
  );
});
