import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CONFIG = `import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock" },
  defaults: {
    timeoutMs: 60_000,
    passRate: 1,
  },
  budget: {
    maxCostUsd: 1,
  },
});
`;

const EXAMPLE_TEST = `import { suite, test, expect, target } from "@promptrun/core";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  mockReply: (prompt) => {
    const p = prompt.toLowerCase();
    if (p.includes("refund") || p.includes("return")) {
      return "Yes — you can request a refund within 30 days with your receipt. Our return policy covers unused items.";
    }
    return "Hi! How can I help you today?";
  },
});

suite("Support: returns", () => {
  test("explains the refund policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite and helpful");
  });
});
`;

export async function initCommand(cwd: string = process.cwd()): Promise<void> {
  const configPath = join(cwd, "promptrun.config.ts");
  const testsDir = join(cwd, "tests");
  const testPath = join(testsDir, "example.llm.ts");

  if (!existsSync(configPath)) {
    writeFileSync(configPath, CONFIG);
    console.log("Created promptrun.config.ts");
  } else {
    console.log("promptrun.config.ts already exists — skipped");
  }

  mkdirSync(testsDir, { recursive: true });
  if (!existsSync(testPath)) {
    writeFileSync(testPath, EXAMPLE_TEST);
    console.log("Created tests/example.llm.ts");
  } else {
    console.log("tests/example.llm.ts already exists — skipped");
  }

  mkdirSync(join(cwd, ".promptrun", "results"), { recursive: true });
  console.log("Done. Run: promptrun run");
}
