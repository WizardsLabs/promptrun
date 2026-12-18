#!/usr/bin/env node
/**
 * Offline smoke for H1 — live single-case rerun + SSE progress.
 *
 * Starts the engine against this example, connects to GET /api/events,
 * POSTs /api/run/:testId for the first discovered case, asserts progress
 * events and a matching RunResult, then exits.
 *
 * Usage (from repo root or this package):
 *   node examples/support-bot/scripts/rerun-smoke.mjs
 *   pnpm --filter support-bot smoke:rerun
 *
 * No telemetry / no external network beyond 127.0.0.1.
 */
import { createRequire, register } from "node:module";
import { request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const exampleRoot = join(here, "..");
const require = createRequire(join(exampleRoot, "package.json"));

/** Same as `promptrun` bin — needed so openCommand can load `promptrun.config.ts`. */
function registerTsx() {
  try {
    const tsxPath = require.resolve("tsx/esm");
    register(tsxPath, pathToFileURL("./"));
  } catch {
    try {
      register("tsx/esm", pathToFileURL("./"));
    } catch {
      /* continue; may fail later if config is .ts */
    }
  }
}

async function loadOpenCommand() {
  registerTsx();
  try {
    const mod = await import("@promptrun/cli");
    if (typeof mod.openCommand === "function") return mod.openCommand;
  } catch {
    /* fall through to dist path */
  }
  const cliRoot = dirname(require.resolve("@promptrun/cli/package.json"));
  const mod = await import(join(cliRoot, "dist/commands/open.js"));
  return mod.openCommand;
}

function collectSseEvents(engineUrl, minEvents, timeoutMs = 20_000) {
  const url = new URL("/api/events", engineUrl);
  const events = [];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      req.destroy();
      reject(new Error(`SSE timeout after ${events.length} events`));
    }, timeoutMs);
    const req = httpRequest(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: "GET",
        headers: { Accept: "text/event-stream" },
      },
      (res) => {
        if (res.statusCode !== 200) {
          clearTimeout(timer);
          reject(new Error(`SSE status ${res.statusCode}`));
          return;
        }
        let buffer = "";
        res.on("data", (chunk) => {
          buffer += chunk.toString("utf8");
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const block of parts) {
            const line = block.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              events.push(JSON.parse(line.slice(6)));
            } catch {
              /* ignore */
            }
          }
          if (events.length >= minEvents) {
            clearTimeout(timer);
            req.destroy();
            resolve(events);
          }
        });
      },
    );
    req.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    req.end();
  });
}

async function main() {
  const openCommand = await loadOpenCommand();
  const port = 18518;
  const result = await openCommand({
    cwd: exampleRoot,
    port,
    ui: false,
    openBrowser: false,
  });

  try {
    // Discover id from the first successful single-case… actually run full discovery
    // via POST without a prior /api/suites (keeps loadTestFiles first-hit reliable).
    // Use a known case title from tests/agent-tools.llm.ts.
    const { createHash } = await import("node:crypto");
    function stableTestId(suite, title) {
      const raw = `${suite}::${title}`;
      const hash = createHash("sha256").update(raw).digest("hex").slice(0, 12);
      const slug = `${suite}/${title}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 64);
      return `${slug}-${hash}`;
    }
    const testId = stableTestId(
      "Support agent tools",
      "fn target captures tool calls",
    );

    const sseTask = collectSseEvents(result.engineUrl, 3);
    await new Promise((r) => setTimeout(r, 100));

    const runRes = await fetch(
      `${result.engineUrl}/api/run/${encodeURIComponent(testId)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    const runBody = await runRes.json();
    if (runRes.status !== 200) {
      throw new Error(`run ${runRes.status}: ${JSON.stringify(runBody)}`);
    }

    const matched = (runBody.suites ?? []).some((s) =>
      (s.tests ?? []).some((t) => t.id === testId),
    );
    if (!matched) throw new Error(`RunResult missing test ${testId}`);

    const events = await sseTask;
    const types = new Set(events.map((e) => e.type));
    if (!types.has("log") && !types.has("test:start")) {
      throw new Error(`Unexpected SSE payload: ${JSON.stringify(events)}`);
    }

    console.log("rerun-smoke OK");
    console.log(`  testId: ${testId}`);
    console.log(`  runId:  ${runBody.id}`);
    console.log(`  events: ${events.map((e) => e.type).join(", ")}`);
  } finally {
    await result.close();
  }
}

main().catch((err) => {
  console.error("rerun-smoke FAILED", err);
  process.exit(1);
});
