import http from "node:http";

export interface MockSseServer {
  url: string;
  port: number;
  close: () => Promise<void>;
}

/**
 * In-process mock chat API that streams OpenAI-style SSE (and optional NDJSON).
 * Used offline by the streaming-chat example — no network egress.
 */
export async function startMockSseServer(): Promise<MockSseServer> {
  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method !== "POST" || !req.url?.startsWith("/v1/chat")) {
      res.writeHead(404).end();
      return;
    }

    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      let prompt = "";
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          message?: string;
          prompt?: string;
        };
        prompt = body.message ?? body.prompt ?? "";
      } catch {
        prompt = "";
      }

      const reply = buildReply(prompt);
      const wantNdjson = req.url?.includes("ndjson");

      if (wantNdjson) {
        res.writeHead(200, {
          "Content-Type": "application/x-ndjson",
          "Cache-Control": "no-cache",
        });
        for (const piece of splitPieces(reply)) {
          res.write(JSON.stringify({ delta: piece }) + "\n");
        }
        res.end();
        return;
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      for (const piece of splitPieces(reply)) {
        const event = {
          choices: [{ delta: { content: piece } }],
        };
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
      res.write("data: [DONE]\n\n");
      res.end();
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });

  // Don't keep the Node process alive after the suite finishes (CI).
  server.unref();

  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind mock SSE server");
  }

  return {
    url: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function buildReply(prompt: string): string {
  const p = prompt.toLowerCase();
  if (p.includes("refund") || p.includes("return")) {
    return "Yes — you can request a refund within 30 days with your receipt.";
  }
  if (p.includes("hello") || p.includes("hi")) {
    return "Hello! How can I help you today?";
  }
  return "I can help with orders, shipping, and returns.";
}

function splitPieces(text: string): string[] {
  const size = Math.max(4, Math.ceil(text.length / 5));
  const pieces: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    pieces.push(text.slice(i, i + size));
  }
  return pieces.length > 0 ? pieces : [text];
}
