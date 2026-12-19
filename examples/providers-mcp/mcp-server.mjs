#!/usr/bin/env node
/**
 * Local MCP server for the offline providers-mcp example.
 * Speaks Content-Length framed JSON-RPC on stdio.
 */
import { stdin, stdout } from "node:process";

let buf = Buffer.alloc(0);

function send(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  stdout.write(body);
}

function handle(msg) {
  if (msg.method === "notifications/initialized") return;
  if (msg.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "promptrun-mock-mcp", version: "1.0.0" },
      },
    });
    return;
  }
  if (msg.method === "tools/list") {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        tools: [
          {
            name: "lookup_order",
            description: "Look up an order",
            inputSchema: {
              type: "object",
              properties: { orderId: { type: "string" } },
              required: ["orderId"],
            },
          },
        ],
      },
    });
    return;
  }
  if (msg.method === "tools/call") {
    const orderId = msg.params?.arguments?.orderId ?? "unknown";
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        content: [
          {
            type: "text",
            text: JSON.stringify({ orderId, status: "shipped" }),
          },
        ],
      },
    });
  }
}

stdin.on("data", (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  while (true) {
    const headerEnd = buf.indexOf("\r\n\r\n");
    if (headerEnd === -1) return;
    const header = buf.subarray(0, headerEnd).toString("utf8");
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) {
      buf = buf.subarray(headerEnd + 4);
      continue;
    }
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (buf.length < start + length) return;
    const raw = buf.subarray(start, start + length).toString("utf8");
    buf = buf.subarray(start + length);
    handle(JSON.parse(raw));
  }
});
