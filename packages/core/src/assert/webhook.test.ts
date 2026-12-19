import { createServer } from "node:http";
import { describe, expect as vitestExpect, it } from "vitest";
import { expect, AssertionError } from "./expect.js";
import type { TargetResponse } from "../types/target.js";
import { emptyMetrics } from "../engine/metrics.js";

function resp(text: string): TargetResponse {
  return {
    text,
    latencyMs: 5,
    toolCalls: [],
    turns: [
      { role: "user", content: "Can I return this?" },
      { role: "assistant", content: text },
    ],
    metrics: emptyMetrics({ latencyMs: 5 }),
  };
}

async function withServer(
  handler: (body: unknown) => unknown,
  run: (url: string) => Promise<void>,
): Promise<void> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk as Buffer));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(handler(body)));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  try {
    await run(`http://127.0.0.1:${address.port}/score`);
  } finally {
    server.close();
  }
}

describe("toPassWebhook", () => {
  it("passes when the grader returns passed", async () => {
    await withServer(
      () => ({ passed: true, score: 1, rationale: "ok" }),
      async (url) => {
        const result = await expect(resp("Refund approved")).toPassWebhook(url);
        vitestExpect(result.passed).toBe(true);
      },
    );
  });

  it("fails closed when the grader is unreachable", async () => {
    await vitestExpect(
      expect(resp("Refund approved")).toPassWebhook("http://127.0.0.1:1/score"),
    ).rejects.toBeInstanceOf(AssertionError);
  });
});
