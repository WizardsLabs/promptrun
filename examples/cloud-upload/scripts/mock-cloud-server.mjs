#!/usr/bin/env node
/**
 * Minimal PromptRun Cloud ingest mock for offline demos.
 * Accepts POST /api/v1/runs?uploadMode=… and GET /health.
 * No telemetry; listens on 127.0.0.1 only.
 */
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

/**
 * @param {{ port?: number, token?: string }} [opts]
 * @returns {Promise<{ baseUrl: string, close: () => Promise<void>, posts: unknown[] }>}
 */
export function startMockCloud(opts = {}) {
  const token = opts.token ?? "promptrun_dev_token";
  /** @type {unknown[]} */
  const posts = [];

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, mock: true }));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/v1/runs") {
      const auth = req.headers.authorization ?? "";
      if (auth !== `Bearer ${token}`) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "unauthorized" }));
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid json" }));
        return;
      }
      const id = `run_mock_${posts.length + 1}`;
      posts.push({
        id,
        uploadMode: url.searchParams.get("uploadMode"),
        body,
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id, runId: id }));
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("expected TCP listen address"));
        return;
      }
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        posts,
        close: () =>
          new Promise((r, j) => server.close((err) => (err ? j(err) : r()))),
      });
    });
  });
}

// Allow `node scripts/mock-cloud-server.mjs` for manual demos.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT ?? 4320);
  const mock = await startMockCloud({ port });
  console.log(`Mock cloud listening on ${mock.baseUrl}`);
  console.log("POST /api/v1/runs  GET /health");
}
