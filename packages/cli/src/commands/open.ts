import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  loadConfig,
  runTests,
  discoverTests,
  loadTestFiles,
  stableTestId,
  type RunResult,
  type TimelineEvent,
} from "@promptrun/core";
import {
  DEFAULT_UI_PORT,
  launchRunnerUi,
  manualUiHint,
  openBrowser,
  waitForHttpOk,
  type LaunchedUi,
} from "./launch-ui.js";

const DEFAULT_PORT = 4318;

type SseClient = ServerResponse;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

export interface OpenOptions {
  cwd?: string;
  port?: number;
  uiPort?: number;
  /** When false, only the engine API is started (no runner-ui). Default true. */
  ui?: boolean;
  /** Open the visual runner in a browser once healthy. Default true when UI starts. */
  openBrowser?: boolean;
}

export interface OpenResult {
  engineUrl: string;
  engineHealthUrl: string;
  ui?: { uiUrl: string; healthUrl: string };
  /** Stop the engine (and runner-ui child, if any). */
  close: () => Promise<void>;
}

/**
 * HTTP API for runner-ui:
 * GET  /health
 * GET  /api/suites
 * POST /api/run/:testId
 * GET  /api/runs/latest
 * GET  /api/events (SSE live timeline)
 */
export async function openCommand(opts: OpenOptions = {}): Promise<OpenResult> {
  const cwd = opts.cwd ?? process.cwd();
  const port = opts.port ?? DEFAULT_PORT;
  const uiPort = opts.uiPort ?? DEFAULT_UI_PORT;
  const startUi = opts.ui !== false;
  const shouldOpenBrowser = opts.openBrowser !== false;
  const sseClients = new Set<SseClient>();
  let latest: RunResult | null = null;
  let launched: LaunchedUi | null = null;

  const resultsDir = join(cwd, ".promptrun", "results");
  const latestPath = join(resultsDir, "latest.json");
  if (existsSync(latestPath)) {
    try {
      latest = JSON.parse(readFileSync(latestPath, "utf8")) as RunResult;
    } catch {
      latest = null;
    }
  }

  function broadcast(event: TimelineEvent): void {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
      client.write(payload);
    }
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const { pathname } = url;

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    // Cross-site write protection
    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      const site = req.headers["sec-fetch-site"];
      if (site && site !== "same-origin" && site !== "none") {
        json(res, 403, { error: "cross-site writes refused" });
        return;
      }
    }

    try {
      if (req.method === "GET" && (pathname === "/health" || pathname === "/api/health")) {
        json(res, 200, {
          ok: true,
          service: "promptrun-engine",
          port,
          uiPort,
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/suites") {
        const config = await loadConfig(cwd);
        const testDir = join(cwd, config.testDir ?? "tests");
        const files = discoverTests(testDir);
        const suites = await loadTestFiles(files);
        json(
          res,
          200,
          suites.map((s) => ({
            title: s.title,
            tags: s.tags,
            tests: s.tests.map((t) => ({
              id: stableTestId(t.suite, t.title, t.eachIndex),
              title: t.title,
              tags: t.tags,
              suite: t.suite,
            })),
          })),
        );
        return;
      }

      if (req.method === "GET" && pathname === "/api/runs/latest") {
        if (!latest && existsSync(latestPath)) {
          latest = JSON.parse(readFileSync(latestPath, "utf8")) as RunResult;
        }
        if (!latest) {
          // try newest file
          if (existsSync(resultsDir)) {
            const files = readdirSync(resultsDir)
              .filter((f) => f.endsWith(".json") && f !== "latest.json")
              .sort()
              .reverse();
            if (files[0]) {
              latest = JSON.parse(
                readFileSync(join(resultsDir, files[0]), "utf8"),
              ) as RunResult;
            }
          }
        }
        json(res, 200, latest ?? { error: "no runs yet" });
        return;
      }

      if (req.method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });
        res.write(`data: ${JSON.stringify({ type: "log", message: "connected", ts: Date.now() })}\n\n`);
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return;
      }

      const runMatch = pathname.match(/^\/api\/run\/(.+)$/);
      if (req.method === "POST" && runMatch) {
        const testId = decodeURIComponent(runMatch[1]!);
        await readBody(req);
        const config = await loadConfig(cwd);
        latest = await runTests({
          cwd,
          config,
          testId,
          onEvent: broadcast,
        });
        json(res, 200, latest);
        return;
      }

      if (req.method === "POST" && pathname === "/api/run") {
        await readBody(req);
        const config = await loadConfig(cwd);
        latest = await runTests({
          cwd,
          config,
          onEvent: broadcast,
        });
        json(res, 200, latest);
        return;
      }

      if (req.method === "GET" && pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!DOCTYPE html>
<html><head><title>PromptRun API</title></head>
<body style="font-family:system-ui;padding:2rem">
  <h1>PromptRun API</h1>
  <p>Port ${port} — for runner-ui</p>
  <ul>
    <li><code>GET /health</code></li>
    <li><code>GET /api/suites</code></li>
    <li><code>POST /api/run/:testId</code></li>
    <li><code>POST /api/run</code></li>
    <li><code>GET /api/runs/latest</code></li>
    <li><code>GET /api/events</code> (SSE)</li>
  </ul>
</body></html>`);
        return;
      }

      json(res, 404, { error: "not found" });
    } catch (e) {
      json(res, 500, {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });

  const engineUrl = `http://127.0.0.1:${port}`;
  const engineHealthUrl = `${engineUrl}/health`;
  console.log(`PromptRun engine listening on ${engineUrl}`);
  console.log(`Engine health: ${engineHealthUrl}`);

  const close = async (): Promise<void> => {
    if (launched?.child && !launched.child.killed) {
      launched.child.kill("SIGTERM");
    }
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  };

  const result: OpenResult = {
    engineUrl,
    engineHealthUrl,
    close,
  };

  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    process.once(sig, () => {
      void close().finally(() => process.exit(0));
    });
  }

  if (!startUi) {
    console.log("UI skipped (--no-ui). Endpoints: /health · /api/suites · /api/run · /api/events");
    return result;
  }

  launched = launchRunnerUi({
    cwd,
    enginePort: port,
    uiPort,
  });

  if (!launched) {
    console.log(manualUiHint(port, uiPort));
    return result;
  }

  console.log(`Starting runner-ui from ${launched.uiDir}…`);
  const healthy = await waitForHttpOk(launched.healthUrl, { timeoutMs: 120_000 });
  if (!healthy) {
    console.error(
      `Timed out waiting for runner-ui health at ${launched.healthUrl}. Engine is still up at ${engineHealthUrl}.`,
    );
    result.ui = { uiUrl: launched.uiUrl, healthUrl: launched.healthUrl };
    return result;
  }

  result.ui = { uiUrl: launched.uiUrl, healthUrl: launched.healthUrl };
  console.log(`Visual runner: ${launched.uiUrl}`);
  console.log(`UI health:     ${launched.healthUrl}`);

  if (shouldOpenBrowser) {
    openBrowser(launched.uiUrl);
  }

  launched.child.on("exit", (code, signal) => {
    if (signal) {
      console.log(`runner-ui exited (${signal})`);
    } else if (code && code !== 0) {
      console.error(`runner-ui exited with code ${code}`);
    }
  });

  return result;
}
