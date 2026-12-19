/**
 * Offline providers, MCP, and webhook grader.
 * Docs: https://promptrunlanding.wizardslabs.com/docs
 */
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { suite, test, expect, target } from "@promptrun/core";

const here = dirname(fileURLToPath(import.meta.url));

suite("Providers, MCP, and webhook grader", () => {
  test("google provider shape stays offline without a key", async () => {
    const gemini = target.provider({
      api: "google",
      model: "gemini-2.0-flash",
      mockReply: () => "Refunds are available within 30 days with a receipt.",
    });
    const response = await gemini.ask("Can I return this?");
    expect(response).toMention("refund");
  });

  test("MCP agent calls the local mock server", async () => {
    const agent = target.mcp({
      command: process.execPath,
      args: [join(here, "..", "mcp-server.mjs")],
      mockReply: (prompt, history) => {
        if (history.some((turn) => turn.role === "tool")) {
          return "Order 42 has shipped.";
        }
        if (/order/i.test(prompt)) {
          return {
            text: "Looking up the order.",
            toolCalls: [
              {
                id: "call_lookup",
                name: "lookup_order",
                arguments: { orderId: "42" },
              },
            ],
          };
        }
        return "How can I help?";
      },
    });
    const response = await agent.ask("Where is order 42?");
    expect(response).toCallTool("lookup_order");
    expect(response).toHaveToolResult("lookup_order", { status: "shipped" });
  });

  test("webhook grader scores the reply", async () => {
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk as Buffer));
      req.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          actual?: string;
        };
        const passed = /refund/i.test(body.actual ?? "");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            passed,
            score: passed ? 1 : 0,
            rationale: passed ? "mentions refund" : "missing refund",
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      throw new Error("webhook mock did not bind");
    }
    try {
      const bot = target.fn({
        handler: () => "Refunds are available within 30 days.",
      });
      const response = await bot.ask("Can I return this?");
      await expect(response).toPassWebhook(
        `http://127.0.0.1:${address.port}/score`,
        { input: "Can I return this?" },
      );
    } finally {
      server.close();
    }
  });
});
