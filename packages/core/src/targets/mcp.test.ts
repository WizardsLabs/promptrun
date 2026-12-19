import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMcpTarget } from "./mcp.js";

const SERVER = `
import { stdin, stdout } from "node:process";
let buf = Buffer.alloc(0);
function send(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  stdout.write("Content-Length: " + body.length + "\\r\\n\\r\\n");
  stdout.write(body);
}
function handle(msg) {
  if (msg.method === "notifications/initialized") return;
  if (msg.method === "initialize") {
    send({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "mock", version: "1" } } });
    return;
  }
  if (msg.method === "tools/list") {
    send({ jsonrpc: "2.0", id: msg.id, result: { tools: [{ name: "lookup_order", inputSchema: { type: "object" } }] } });
    return;
  }
  if (msg.method === "tools/call") {
    send({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: JSON.stringify({ status: "shipped" }) }] } });
  }
}
stdin.on("data", (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (true) {
    const headerEnd = buf.indexOf("\\r\\n\\r\\n");
    if (headerEnd === -1) return;
    const header = buf.subarray(0, headerEnd).toString("utf8");
    const match = /Content-Length:\\s*(\\d+)/i.exec(header);
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (buf.length < start + length) return;
    const raw = buf.subarray(start, start + length).toString("utf8");
    buf = buf.subarray(start + length);
    handle(JSON.parse(raw));
  }
});
`;

describe("target.mcp", () => {
  it("lists and calls tools on a local stdio server", async () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-mcp-"));
    const serverPath = join(dir, "server.mjs");
    writeFileSync(serverPath, SERVER);
    try {
      const agent = createMcpTarget({
        command: process.execPath,
        args: [serverPath],
        mockReply: (_prompt, history) => {
          if (history.some((turn) => turn.role === "tool")) {
            return "Order 42 has shipped.";
          }
          return {
            text: "Looking up the order.",
            toolCalls: [
              { id: "call_1", name: "lookup_order", arguments: { orderId: "42" } },
            ],
          };
        },
      });
      const response = await agent.ask("Where is order 42?");
      expect(response.toolCalls[0]?.name).toBe("lookup_order");
      expect(response.toolCalls[0]?.result).toEqual({ status: "shipped" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
